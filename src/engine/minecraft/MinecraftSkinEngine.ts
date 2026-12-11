import * as THREE from 'three';
import type { PlayerSkinContract, SkinModelVariant } from '../../types/rivalzCore';
import { sanitizeSafeAssetUrl } from '../../utils/security';
import { RIVALZ_API_PATHS, RIVALZ_CORE_CONFIG } from '../../services/rivalzContractConfig';

export type CharacterPoseMode =
  | 'standing_idle'
  | 'selected_inspect'
  | 'combat_pose'
  | 'walk';

export interface MinecraftSkinRigHandle {
  root: THREE.Group;
  headPivot: THREE.Group;
  bodyPivot: THREE.Group;
  rightArmPivot: THREE.Group;
  leftArmPivot: THREE.Group;
  rightLegPivot: THREE.Group;
  leftLegPivot: THREE.Group;
  capePivot: THREE.Group;
  hitboxMesh: THREE.Mesh;
  updateAnimation: (opts: {
    elapsedSec: number;
    dt: number;
    pose: CharacterPoseMode;
    pointerX?: number;
    pointerY?: number;
    subdued?: boolean;
    highlightBoost?: number;
    phaseOffset?: number;
    walkSpeed?: number;
  }) => void;
  setSkin: (skin: PlayerSkinContract) => void;
  setOuterLayersVisible: (visible: boolean) => void;
  setCastShadow: (castShadow: boolean) => void;
  setHitboxMemberUuid: (uuid: string) => void;
  dispose: () => void;
}

const SKIN_TEXTURE_CACHE = new Map<string, Promise<THREE.Texture>>();
const SKIN_CANVAS_CACHE = new Map<string, Promise<HTMLCanvasElement>>();
const CAPE_TEXTURE_CACHE = new Map<string, Promise<THREE.Texture | null>>();

const SHARED_HITBOX_MAT = new THREE.MeshBasicMaterial({
  transparent: true,
  opacity: 0,
  depthWrite: false,
  colorWrite: false,
});

interface SharedRigGeometrySet {
  rightLeg: THREE.BoxGeometry;
  rightPants: THREE.BoxGeometry;
  leftLeg: THREE.BoxGeometry;
  leftPants: THREE.BoxGeometry;
  torso: THREE.BoxGeometry;
  jacket: THREE.BoxGeometry;
  head: THREE.BoxGeometry;
  hat: THREE.BoxGeometry;
  rightArm: THREE.BoxGeometry;
  rightSleeve: THREE.BoxGeometry;
  leftArm: THREE.BoxGeometry;
  leftSleeve: THREE.BoxGeometry;
  cape: THREE.BoxGeometry;
  hitbox: THREE.BoxGeometry;
}

const SHARED_RIG_GEOMETRIES: Partial<Record<SkinModelVariant, SharedRigGeometrySet>> = {};

function hashString(input: string): number {
  let h = 2166136261 >>> 0;
  for (let i = 0; i < input.length; i++) {
    h ^= input.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

function makeRng(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function configureMinecraftTexture(tex: THREE.Texture): THREE.Texture {
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.magFilter = THREE.NearestFilter;
  tex.minFilter = THREE.NearestFilter;
  tex.generateMipmaps = false;
  tex.anisotropy = 1;
  tex.wrapS = THREE.ClampToEdgeWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  tex.needsUpdate = true;
  return tex;
}

/**
 * Deterministic 64x64 procedural Minecraft skin canvas when no external
 * skin URL is supplied or if a remote host fails to respond.
 */
export function createFallbackSkinCanvas(seedKey: string): HTMLCanvasElement {
  const seed = hashString(seedKey || 'RivalzPlayer');
  const rng = makeRng(seed);
  const canvas = document.createElement('canvas');
  canvas.width = 64;
  canvas.height = 64;
  const ctx = canvas.getContext('2d')!;
  ctx.imageSmoothingEnabled = false;
  ctx.clearRect(0, 0, 64, 64);

  const skinTones = [
    ['#E4B896', '#C89874'],
    ['#D2A17C', '#B17E59'],
    ['#A77250', '#865536'],
    ['#F0CBB0', '#D4A88A'],
  ];
  const shirtColors = [
    ['#1E1929', '#8429E8'],
    ['#19212E', '#60A5FA'],
    ['#261F18', '#F2BC45'],
    ['#1B231E', '#4ADE80'],
    ['#29171B', '#EF4444'],
    ['#1D2028', '#E2E8F0'],
  ];
  const hairColors = [
    ['#1B1622', '#0F0C14'],
    ['#4A3122', '#322015'],
    ['#8D6E46', '#694F2E'],
    ['#292C36', '#171920'],
    ['#D6B46C', '#AE8C46'],
  ];
  const eyeColors = ['#8429E8', '#38BDF8', '#22C55E', '#F59E0B', '#CBD5E1'];

  const [skin, skinShade] = skinTones[seed % skinTones.length];
  const [shirt, trim] = shirtColors[(seed >>> 3) % shirtColors.length];
  const [hair, hairShade] = hairColors[(seed >>> 6) % hairColors.length];
  const eye = eyeColors[(seed >>> 9) % eyeColors.length];

  const fill = (x: number, y: number, w: number, h: number, c: string) => {
    ctx.fillStyle = c;
    ctx.fillRect(x, y, w, h);
  };
  const dither = (
    x: number,
    y: number,
    w: number,
    h: number,
    a: string,
    b: string,
    p = 0.2,
  ) => {
    for (let py = y; py < y + h; py++) {
      for (let px = x; px < x + w; px++) {
        ctx.fillStyle = rng() < p ? b : a;
        ctx.fillRect(px, py, 1, 1);
      }
    }
  };

  // Head base (0,0 -> 32x16)
  dither(8, 0, 8, 8, hair, hairShade, 0.3);
  dither(16, 0, 8, 8, skinShade, skin, 0.2);
  dither(0, 8, 8, 8, skin, skinShade, 0.14);
  dither(16, 8, 8, 8, skin, skinShade, 0.14);
  dither(0, 8, 8, 3, hair, hairShade, 0.28);
  dither(16, 8, 8, 3, hair, hairShade, 0.28);
  dither(24, 8, 8, 8, hair, hairShade, 0.3);
  dither(8, 8, 8, 8, skin, skinShade, 0.1);
  dither(8, 8, 8, 2, hair, hairShade, 0.3);
  fill(8, 10, 1, 1, hair);
  fill(15, 10, 1, 1, hair);
  // Crisp Minecraft eyes + brow
  fill(9, 12, 1, 1, '#FFFFFF');
  fill(10, 12, 1, 1, eye);
  fill(13, 12, 1, 1, eye);
  fill(14, 12, 1, 1, '#FFFFFF');
  fill(11, 14, 2, 1, skinShade);

  // Subtle hair fringe & crown accent on Hat Overlay (32,0)
  fill(40, 8, 8, 1, hairShade);
  fill(40, 9, 2, 1, hair);
  fill(46, 9, 2, 1, hair);
  fill(40, 10, 8, 1, trim);

  // Torso (16,16) + Jacket overlay trim (16,32)
  dither(16, 16, 24, 16, shirt, '#111018', 0.18);
  fill(22, 20, 4, 2, skinShade);
  fill(20, 29, 8, 2, trim);
  fill(23, 22, 2, 7, trim);
  fill(20, 36, 1, 12, trim);
  fill(27, 36, 1, 12, trim);

  // Legs (0,16 & 16,48)
  const paintLeg = (ox: number, oy: number) => {
    dither(ox, oy, 16, 16, '#171522', '#0D0C12', 0.18);
    fill(ox, oy + 13, 16, 3, '#0B0A0F');
  };
  paintLeg(0, 16);
  paintLeg(16, 48);

  // Arms (40,16 & 32,48)
  const paintArm = (ox: number, oy: number) => {
    dither(ox, oy, 16, 10, shirt, '#111018', 0.2);
    fill(ox, oy + 9, 16, 1, trim);
    dither(ox, oy + 10, 16, 6, skin, skinShade, 0.14);
  };
  paintArm(40, 16);
  paintArm(32, 48);

  return canvas;
}

let SHARED_CONTACT_SHADOW_TEX: THREE.CanvasTexture | null = null;

export function getSharedContactShadowTexture(): THREE.CanvasTexture {
  if (SHARED_CONTACT_SHADOW_TEX) return SHARED_CONTACT_SHADOW_TEX;
  const size = 128;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const half = size / 2;
  const grad = ctx.createRadialGradient(half, half, 4, half, half, half);
  grad.addColorStop(0, 'rgba(0, 0, 0, 0.85)');
  grad.addColorStop(0.5, 'rgba(0, 0, 0, 0.38)');
  grad.addColorStop(1, 'rgba(0, 0, 0, 0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  SHARED_CONTACT_SHADOW_TEX = tex;
  return tex;
}

export function createFallbackSkinTexture(seedKey: string): THREE.CanvasTexture {
  const tex = new THREE.CanvasTexture(createFallbackSkinCanvas(seedKey));
  return configureMinecraftTexture(tex) as THREE.CanvasTexture;
}

/**
 * Strips solid-opaque alpha-less background rectangles from outer overlay regions
 * if an exported PNG lacks an alpha channel, and normalizes 64x32 legacy skins
 * into modern 64x64 coordinates with crisp nearest-neighbor scaling.
 */
function normalizeSkinImageTo64x64Canvas(img: HTMLImageElement): HTMLCanvasElement {
  const canvas = document.createElement('canvas');
  canvas.width = 64;
  canvas.height = 64;
  const ctx = canvas.getContext('2d')!;
  ctx.imageSmoothingEnabled = false;
  ctx.clearRect(0, 0, 64, 64);

  const isLegacy =
    (img.width === 64 && img.height === 32) ||
    Math.abs(img.width / Math.max(1, img.height) - 2) < 0.05;

  if (isLegacy) {
    ctx.drawImage(img, 0, 0, img.width, img.height, 0, 0, 64, 32);
    // Mirror right leg (0,16) -> left leg (16,48)
    ctx.drawImage(canvas, 0, 16, 16, 16, 16, 48, 16, 16);
    // Mirror right arm (40,16) -> left arm (32,48)
    ctx.drawImage(canvas, 40, 16, 16, 16, 32, 48, 16, 16);
  } else {
    ctx.drawImage(img, 0, 0, img.width, img.height, 0, 0, 64, 64);
  }

  // Guard against broken PNGs that encoded unused transparency on hat corner (32,0) as solid opaque black
  try {
    const corner = ctx.getImageData(32, 0, 1, 1).data;
    if (corner[3] === 255) {
      const hatSample = ctx.getImageData(32, 0, 32, 16);
      const d = hatSample.data;
      let opaqueCount = 0;
      for (let i = 3; i < d.length; i += 4) {
        if (d[i] === 255) opaqueCount++;
      }
      if (opaqueCount === 32 * 16) {
        for (let i = 0; i < d.length; i += 4) {
          if (d[i] === corner[0] && d[i + 1] === corner[1] && d[i + 2] === corner[2]) {
            d[i + 3] = 0;
          }
        }
        ctx.putImageData(hatSample, 32, 0);
      }
    }
  } catch {
    // Ignore CORS readback restrictions on unconfigured headers
  }

  return canvas;
}

function loadImageWithTimeout(url: string, timeoutMs = 4500): Promise<HTMLImageElement | null> {
  if (typeof Image === 'undefined') return Promise.resolve(null);
  return new Promise<HTMLImageElement | null>((resolve) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    let settled = false;
    const timer = window.setTimeout(() => {
      if (!settled) {
        settled = true;
        resolve(null);
      }
    }, timeoutMs);

    img.onload = () => {
      if (settled) return;
      settled = true;
      window.clearTimeout(timer);
      resolve(img);
    };

    img.onerror = () => {
      if (settled) return;
      settled = true;
      window.clearTimeout(timer);
      resolve(null);
    };

    img.src = url;
  });
}

function buildSkinUrlCandidates(skin: PlayerSkinContract): string[] {
  const candidates: string[] = [];
  const officialProxyUrl =
    skin.uuid
      ? `${RIVALZ_CORE_CONFIG.apiBaseUrl}${RIVALZ_API_PATHS.playerSkinTexture(skin.uuid)}`
      : null;
  const directSafeUrl = sanitizeSafeAssetUrl(
    skin.skinUrl,
    RIVALZ_CORE_CONFIG.apiBaseUrl,
  );

  // Prefer the official HTTPS proxy texture endpoint when cached texture is available,
  // avoiding unnecessary 400 calls when backend reports cachedTextureAvailable === false.
  if (skin.cachedTextureAvailable === true && officialProxyUrl) {
    candidates.push(officialProxyUrl);
  }
  if (directSafeUrl && !candidates.includes(directSafeUrl)) {
    candidates.push(directSafeUrl);
  }
  if (
    skin.cachedTextureAvailable !== false &&
    officialProxyUrl &&
    !candidates.includes(officialProxyUrl)
  ) {
    candidates.push(officialProxyUrl);
  }

  return candidates;
}

export function loadCachedMinecraftSkinCanvas(
  skin: PlayerSkinContract,
): Promise<HTMLCanvasElement> {
  const candidates = buildSkinUrlCandidates(skin);
  const cacheKey =
    candidates[0] || `fallback:${skin.uuid || skin.username}`;
  const existing = SKIN_CANVAS_CACHE.get(cacheKey);
  if (existing) return existing;

  const promise = (async (): Promise<HTMLCanvasElement> => {
    for (const url of candidates) {
      const img = await loadImageWithTimeout(url);
      if (img) {
        try {
          return normalizeSkinImageTo64x64Canvas(img);
        } catch {
          // try next candidate
        }
      }
    }
    return createFallbackSkinCanvas(skin.uuid || skin.username);
  })();

  SKIN_CANVAS_CACHE.set(cacheKey, promise);
  return promise;
}

export function loadCachedMinecraftSkinTexture(
  skin: PlayerSkinContract,
): Promise<THREE.Texture> {
  const candidates = buildSkinUrlCandidates(skin);
  const cacheKey =
    candidates[0] || `fallback:${skin.uuid || skin.username}`;
  const existing = SKIN_TEXTURE_CACHE.get(cacheKey);
  if (existing) return existing;

  const promise = loadCachedMinecraftSkinCanvas(skin).then((canvas) => {
    const tex = new THREE.CanvasTexture(canvas);
    return configureMinecraftTexture(tex);
  });

  SKIN_TEXTURE_CACHE.set(cacheKey, promise);
  return promise;
}

export function loadCachedMinecraftCapeTexture(
  capeUrl: string | null | undefined,
): Promise<THREE.Texture | null> {
  const safeUrl = sanitizeSafeAssetUrl(capeUrl, RIVALZ_CORE_CONFIG.apiBaseUrl);
  if (!safeUrl) return Promise.resolve(null);

  const existing = CAPE_TEXTURE_CACHE.get(safeUrl);
  if (existing) return existing;

  const promise = (async (): Promise<THREE.Texture | null> => {
    const img = await loadImageWithTimeout(safeUrl);
    if (!img) return null;
    const canvas = document.createElement('canvas');
    canvas.width = 64;
    canvas.height = 32;
    const ctx = canvas.getContext('2d')!;
    ctx.imageSmoothingEnabled = false;
    ctx.clearRect(0, 0, 64, 32);
    ctx.drawImage(img, 0, 0, Math.min(64, img.width), Math.min(32, img.height), 0, 0, 64, 32);
    const tex = new THREE.CanvasTexture(canvas);
    return configureMinecraftTexture(tex);
  })();

  CAPE_TEXTURE_CACHE.set(safeUrl, promise);
  return promise;
}

/**
 * Exact Mojang skin/cape UV mapping onto Three.js BoxGeometry.
 */
function applyBoxUVs(
  geo: THREE.BoxGeometry,
  u: number,
  v: number,
  w: number,
  h: number,
  d: number,
  texW = 64,
  texH = 64,
): THREE.BoxGeometry {
  const uvAttr = geo.attributes.uv as THREE.BufferAttribute;

  const setFace = (
    faceIdx: number,
    px: number,
    py: number,
    pw: number,
    ph: number,
  ) => {
    const eps = 0.0002;
    const u0 = px / texW + eps;
    const u1 = (px + pw) / texW - eps;
    const vTop = 1 - py / texH - eps;
    const vBot = 1 - (py + ph) / texH + eps;
    const base = faceIdx * 4;
    uvAttr.setXY(base + 0, u0, vTop);
    uvAttr.setXY(base + 1, u1, vTop);
    uvAttr.setXY(base + 2, u0, vBot);
    uvAttr.setXY(base + 3, u1, vBot);
  };

  // BoxGeometry face order:
  // 0: +X (char's anatomical left), 1: -X (char's anatomical right),
  // 2: +Y (top), 3: -Y (bottom), 4: +Z (front), 5: -Z (back)
  setFace(0, u + d + w, v + d, d, h);
  setFace(1, u, v + d, d, h);
  setFace(2, u + d, v, w, d);
  setFace(3, u + d + w, v, w, d);
  setFace(4, u + d, v + d, w, h);
  setFace(5, u + d + w + d, v + d, w, h);
  uvAttr.needsUpdate = true;
  return geo;
}

/**
 * Builds and caches unit-scale (blockUnit = 1.0) BoxGeometries per model variant
 * so multi-member team formations share all mesh buffers without allocating duplicate
 * BoxGeometries per character.
 */
function getSharedRigGeometries(model: SkinModelVariant): SharedRigGeometrySet {
  const existing = SHARED_RIG_GEOMETRIES[model];
  if (existing) return existing;

  const px = 1 / 16;
  const armW = model === 'alex' ? 3 : 4;

  // Cape outer side faces -Z (away from player's back) -> swap front/back faces so
  // Mojang's primary cape graphic at (1, 1, 10, 16) renders on the outward -Z side.
  const capeGeo = new THREE.BoxGeometry(10 * px, 16 * px, 1 * px);
  const capeUv = capeGeo.attributes.uv as THREE.BufferAttribute;
  const setCapeFace = (faceIdx: number, pxX: number, pyY: number, pw: number, ph: number) => {
    const eps = 0.0002;
    const u0 = pxX / 64 + eps;
    const u1 = (pxX + pw) / 64 - eps;
    const vTop = 1 - pyY / 32 - eps;
    const vBot = 1 - (pyY + ph) / 32 + eps;
    const base = faceIdx * 4;
    capeUv.setXY(base + 0, u0, vTop);
    capeUv.setXY(base + 1, u1, vTop);
    capeUv.setXY(base + 2, u0, vBot);
    capeUv.setXY(base + 3, u1, vBot);
  };
  setCapeFace(0, 11, 1, 1, 16);
  setCapeFace(1, 0, 1, 1, 16);
  setCapeFace(2, 1, 0, 10, 1);
  setCapeFace(3, 11, 0, 10, 1);
  setCapeFace(4, 12, 1, 10, 16); // inner side facing torso
  setCapeFace(5, 1, 1, 10, 16); // outer side visible from behind
  capeUv.needsUpdate = true;

  const set: SharedRigGeometrySet = {
    rightLeg: applyBoxUVs(new THREE.BoxGeometry(4 * px, 12 * px, 4 * px), 0, 16, 4, 12, 4),
    rightPants: applyBoxUVs(new THREE.BoxGeometry(4.5 * px, 12.5 * px, 4.5 * px), 0, 32, 4, 12, 4),
    leftLeg: applyBoxUVs(new THREE.BoxGeometry(4 * px, 12 * px, 4 * px), 16, 48, 4, 12, 4),
    leftPants: applyBoxUVs(new THREE.BoxGeometry(4.5 * px, 12.5 * px, 4.5 * px), 0, 48, 4, 12, 4),
    torso: applyBoxUVs(new THREE.BoxGeometry(8 * px, 12 * px, 4 * px), 16, 16, 8, 12, 4),
    jacket: applyBoxUVs(new THREE.BoxGeometry(8.5 * px, 12.5 * px, 4.5 * px), 16, 32, 8, 12, 4),
    head: applyBoxUVs(new THREE.BoxGeometry(8 * px, 8 * px, 8 * px), 0, 0, 8, 8, 8),
    hat: applyBoxUVs(new THREE.BoxGeometry(8.9 * px, 8.9 * px, 8.9 * px), 32, 0, 8, 8, 8),
    rightArm: applyBoxUVs(
      new THREE.BoxGeometry(armW * px, 12 * px, 4 * px),
      40,
      16,
      armW,
      12,
      4,
    ),
    rightSleeve: applyBoxUVs(
      new THREE.BoxGeometry((armW + 0.5) * px, 12.5 * px, 4.5 * px),
      40,
      32,
      armW,
      12,
      4,
    ),
    leftArm: applyBoxUVs(
      new THREE.BoxGeometry(armW * px, 12 * px, 4 * px),
      32,
      48,
      armW,
      12,
      4,
    ),
    leftSleeve: applyBoxUVs(
      new THREE.BoxGeometry((armW + 0.5) * px, 12.5 * px, 4.5 * px),
      48,
      48,
      armW,
      12,
      4,
    ),
    cape: capeGeo,
    hitbox: new THREE.BoxGeometry(13 * px, 33 * px, 8 * px),
  };

  SHARED_RIG_GEOMETRIES[model] = set;
  return set;
}

/**
 * Builds an articulated Steve (4px arms) or Alex (3px arms) Minecraft player rig
 * with crisp alpha-cutout outer layers, optional cape, shared geometry reuse,
 * layer-1 proxy raycast hitbox, nearest-neighbor filtering, and grounded feet at y=0.
 */
export function createMinecraftSkinRig(opts: {
  skin: PlayerSkinContract;
  blockUnit?: number;
  initialPose?: CharacterPoseMode;
  castShadow?: boolean;
  memberUuid?: string;
}): MinecraftSkinRigHandle {
  const unit = opts.blockUnit ?? 0.92;
  const px = 1 / 16; // Geometry is unit-normalized; root scale applies blockUnit
  const model: SkinModelVariant = opts.skin.model === 'alex' ? 'alex' : 'steve';
  const armW = model === 'alex' ? 3 : 4;
  const geos = getSharedRigGeometries(model);

  const root = new THREE.Group();
  root.scale.setScalar(unit);
  const bodyPivot = new THREE.Group();
  root.add(bodyPivot);

  const fallbackTex = createFallbackSkinTexture(
    opts.skin.uuid || opts.skin.username,
  );

  const baseMat = new THREE.MeshStandardMaterial({
    map: fallbackTex,
    roughness: 0.78,
    metalness: 0.04,
  });

  // Alpha-cutout (transparent: false + alphaTest: 0.5 + depthWrite: true) prevents
  // depth sorting artifacts where outer hair/jacket layers render out of order.
  const overlayMat = new THREE.MeshStandardMaterial({
    map: fallbackTex,
    roughness: 0.72,
    metalness: 0.05,
    transparent: false,
    alphaTest: 0.5,
    side: THREE.DoubleSide,
  });

  const capeMat = new THREE.MeshStandardMaterial({
    map: fallbackTex,
    roughness: 0.8,
    metalness: 0.05,
  });

  const shadowDefault = opts.castShadow ?? true;
  const shadowMeshes: THREE.Mesh[] = [];
  const overlayMeshes: THREE.Mesh[] = [];

  // Right Leg (-2px) + Right Pants Overlay
  const rightLegPivot = new THREE.Group();
  rightLegPivot.position.set(-2 * px, 12 * px, 0);
  const rightLeg = new THREE.Mesh(geos.rightLeg, baseMat);
  rightLeg.position.y = -6 * px;
  rightLeg.receiveShadow = true;
  const rightPants = new THREE.Mesh(geos.rightPants, overlayMat);
  rightPants.position.y = -6 * px;
  rightLegPivot.add(rightLeg, rightPants);
  bodyPivot.add(rightLegPivot);
  shadowMeshes.push(rightLeg, rightPants);
  overlayMeshes.push(rightPants);

  // Left Leg (+2px) + Left Pants Overlay
  const leftLegPivot = new THREE.Group();
  leftLegPivot.position.set(2 * px, 12 * px, 0);
  const leftLeg = new THREE.Mesh(geos.leftLeg, baseMat);
  leftLeg.position.y = -6 * px;
  leftLeg.receiveShadow = true;
  const leftPants = new THREE.Mesh(geos.leftPants, overlayMat);
  leftPants.position.y = -6 * px;
  leftLegPivot.add(leftLeg, leftPants);
  bodyPivot.add(leftLegPivot);
  shadowMeshes.push(leftLeg, leftPants);
  overlayMeshes.push(leftPants);

  // Torso + Jacket Overlay
  const torso = new THREE.Mesh(geos.torso, baseMat);
  torso.position.set(0, 18 * px, 0);
  torso.receiveShadow = true;
  const jacket = new THREE.Mesh(geos.jacket, overlayMat);
  jacket.position.set(0, 18 * px, 0);
  bodyPivot.add(torso, jacket);
  shadowMeshes.push(torso, jacket);
  overlayMeshes.push(jacket);

  // Cape Pivot attached at upper shoulders (-Z back)
  const capePivot = new THREE.Group();
  capePivot.position.set(0, 23.6 * px, -2.15 * px);
  const capeMesh = new THREE.Mesh(geos.cape, capeMat);
  capeMesh.position.set(0, -8 * px, -0.5 * px);
  capeMesh.visible = false;
  capePivot.rotation.x = 0.14;
  capePivot.add(capeMesh);
  bodyPivot.add(capePivot);
  shadowMeshes.push(capeMesh);

  // Head + Hat Overlay
  const headPivot = new THREE.Group();
  headPivot.position.set(0, 24 * px, 0);
  const head = new THREE.Mesh(geos.head, baseMat);
  head.position.set(0, 4 * px, 0);
  head.receiveShadow = true;
  const hat = new THREE.Mesh(geos.hat, overlayMat);
  hat.position.set(0, 4 * px, 0);
  headPivot.add(head, hat);
  bodyPivot.add(headPivot);
  shadowMeshes.push(head, hat);
  overlayMeshes.push(hat);

  // Right Arm + Right Sleeve (4px Steve / 3px Alex) flush against torso side
  const armPivotX = (4 + armW / 2) * px;
  const rightArmPivot = new THREE.Group();
  rightArmPivot.position.set(-armPivotX, 22 * px, 0);
  const rightArm = new THREE.Mesh(geos.rightArm, baseMat);
  rightArm.position.y = -4 * px;
  rightArm.receiveShadow = true;
  const rightSleeve = new THREE.Mesh(geos.rightSleeve, overlayMat);
  rightSleeve.position.y = -4 * px;
  rightArmPivot.add(rightArm, rightSleeve);
  bodyPivot.add(rightArmPivot);
  shadowMeshes.push(rightArm, rightSleeve);
  overlayMeshes.push(rightSleeve);

  // Left Arm + Left Sleeve
  const leftArmPivot = new THREE.Group();
  leftArmPivot.position.set(armPivotX, 22 * px, 0);
  const leftArm = new THREE.Mesh(geos.leftArm, baseMat);
  leftArm.position.y = -4 * px;
  leftArm.receiveShadow = true;
  const leftSleeve = new THREE.Mesh(geos.leftSleeve, overlayMat);
  leftSleeve.position.y = -4 * px;
  leftArmPivot.add(leftArm, leftSleeve);
  bodyPivot.add(leftArmPivot);
  shadowMeshes.push(leftArm, leftSleeve);
  overlayMeshes.push(leftSleeve);

  // Dedicated invisible proxy hitbox on layer 1 for smooth, jitter-free hovering/picking
  const hitboxMesh = new THREE.Mesh(geos.hitbox, SHARED_HITBOX_MAT);
  hitboxMesh.position.set(0, 16.5 * px, 0);
  hitboxMesh.layers.set(1);
  hitboxMesh.userData.memberUuid = opts.memberUuid || opts.skin.uuid;
  root.add(hitboxMesh);

  const applyShadowSetting = (enabled: boolean) => {
    for (const m of shadowMeshes) {
      m.castShadow = enabled;
    }
  };
  applyShadowSetting(shadowDefault);

  let alive = true;
  let skinSignature = '';
  let capeSignature = '';
  let userOuterLayersVisible = true;
  let contractSupportsOuter = opts.skin.outerLayersSupported !== false;

  const syncOuterLayerVisibility = () => {
    const visible = contractSupportsOuter && userOuterLayersVisible;
    for (const om of overlayMeshes) {
      om.visible = visible;
    }
  };

  const applySkinTexture = (skinContract: PlayerSkinContract) => {
    contractSupportsOuter = skinContract.outerLayersSupported !== false;
    syncOuterLayerVisibility();

    const nextSig = `${skinContract.uuid}|${skinContract.skinUrl ?? ''}|${String(skinContract.cachedTextureAvailable)}`;
    if (nextSig !== skinSignature) {
      skinSignature = nextSig;
      void loadCachedMinecraftSkinTexture(skinContract).then((tex) => {
        if (!alive) return;
        baseMat.map = tex;
        baseMat.needsUpdate = true;
        overlayMat.map = tex;
        overlayMat.needsUpdate = true;
      });
    }

    const nextCapeSig = skinContract.capeUrl || '';
    if (nextCapeSig !== capeSignature) {
      capeSignature = nextCapeSig;
      if (!nextCapeSig) {
        capeMesh.visible = false;
      } else {
        void loadCachedMinecraftCapeTexture(nextCapeSig).then((tex) => {
          if (!alive) return;
          if (tex) {
            capeMat.map = tex;
            capeMat.needsUpdate = true;
            capeMesh.visible = true;
          } else {
            capeMesh.visible = false;
          }
        });
      }
    }
  };
  applySkinTexture(opts.skin);

  const animState = {
    bodyY: 0,
    legX: opts.initialPose === 'combat_pose' ? 0.2 : 0.03,
    rightArmX: opts.initialPose === 'combat_pose' ? -0.75 : -0.05,
    leftArmX: opts.initialPose === 'combat_pose' ? -0.35 : 0.05,
    rightArmZ: 0.05,
    leftArmZ: -0.05,
    headY: 0,
    headX: 0,
    torsoRotY: opts.initialPose === 'combat_pose' ? -0.18 : 0.06,
    capeX: 0.14,
  };

  const updateAnimation: MinecraftSkinRigHandle['updateAnimation'] = ({
    elapsedSec,
    dt,
    pose,
    pointerX = 0,
    pointerY = 0,
    subdued = false,
    highlightBoost = 0,
    phaseOffset = 0,
    walkSpeed = 1,
  }) => {
    const safeDt = Math.min(0.05, Math.max(0.001, dt));
    const t = elapsedSec + phaseOffset;
    const breath = Math.sin(t * 1.65);
    const sway = Math.sin(t * 0.95);

    let tLegX = 0.03 + breath * 0.012;
    let tRightArmX = -0.05 + breath * 0.025;
    let tLeftArmX = 0.05 - breath * 0.025;
    let tRightArmZ = 0.045 + Math.abs(breath) * 0.02;
    let tLeftArmZ = -0.045 - Math.abs(breath) * 0.02;
    let tTorsoRotY = 0.04 + sway * 0.035;
    let tCapeX = 0.12 + Math.abs(sway) * 0.05;
    let tWalkBobY = 0;

    if (pose === 'walk') {
      const stride = Math.sin(t * 6.8 * Math.max(0.4, walkSpeed));
      tLegX = stride * 0.48;
      tRightArmX = -stride * 0.44;
      tLeftArmX = stride * 0.44;
      tRightArmZ = 0.06;
      tLeftArmZ = -0.06;
      tTorsoRotY = stride * 0.06;
      tCapeX = 0.34 + Math.abs(stride) * 0.14;
      tWalkBobY = Math.abs(stride) * (0.4 * px);
    } else if (pose === 'selected_inspect') {
      tLegX = 0.06;
      tRightArmX = -0.22 + breath * 0.035;
      tLeftArmX = 0.1 - breath * 0.025;
      tRightArmZ = 0.09;
      tLeftArmZ = -0.07;
      tTorsoRotY = 0.1 + sway * 0.03;
      tCapeX = 0.16 + Math.abs(breath) * 0.04;
    } else if (pose === 'combat_pose') {
      tLegX = 0.22;
      tRightArmX = -0.76 + Math.sin(t * 2.1) * 0.05;
      tLeftArmX = -0.38;
      tRightArmZ = 0.14;
      tLeftArmZ = -0.16;
      tTorsoRotY = -0.2;
      tCapeX = 0.24 + Math.abs(breath) * 0.06;
    }

    // Keep soles grounded on y=0 regardless of stride angle
    const strideDrop = 12 * px * (1 - Math.cos(Math.abs(tLegX)));
    const tBodyY = -strideDrop + tWalkBobY;

    const tHeadY =
      THREE.MathUtils.clamp(pointerX * 0.36, -0.45, 0.45) + sway * 0.04;
    const tHeadX =
      THREE.MathUtils.clamp(-pointerY * 0.2, -0.26, 0.26) + breath * 0.025;

    const lambda = 7.5;
    animState.bodyY = THREE.MathUtils.damp(animState.bodyY, tBodyY, lambda, safeDt);
    animState.legX = THREE.MathUtils.damp(animState.legX, tLegX, lambda, safeDt);
    animState.rightArmX = THREE.MathUtils.damp(animState.rightArmX, tRightArmX, lambda, safeDt);
    animState.leftArmX = THREE.MathUtils.damp(animState.leftArmX, tLeftArmX, lambda, safeDt);
    animState.rightArmZ = THREE.MathUtils.damp(animState.rightArmZ, tRightArmZ, lambda, safeDt);
    animState.leftArmZ = THREE.MathUtils.damp(animState.leftArmZ, tLeftArmZ, lambda, safeDt);
    animState.headY = THREE.MathUtils.damp(animState.headY, tHeadY, 6.5, safeDt);
    animState.headX = THREE.MathUtils.damp(animState.headX, tHeadX, 6.5, safeDt);
    animState.torsoRotY = THREE.MathUtils.damp(animState.torsoRotY, tTorsoRotY, 5.5, safeDt);
    animState.capeX = THREE.MathUtils.damp(animState.capeX, tCapeX, 5.5, safeDt);

    bodyPivot.position.y = animState.bodyY;
    bodyPivot.rotation.y = animState.torsoRotY;

    rightLegPivot.rotation.set(animState.legX, 0, 0);
    leftLegPivot.rotation.set(-animState.legX * 0.85, 0, 0);

    rightArmPivot.rotation.set(animState.rightArmX, 0, animState.rightArmZ);
    leftArmPivot.rotation.set(animState.leftArmX, 0, animState.leftArmZ);
    headPivot.rotation.set(animState.headX, animState.headY, 0);
    capePivot.rotation.set(animState.capeX, 0, 0);

    // Controlled studio luminance without purple wash
    const baseBrightness = subdued ? 0.68 : 1.0;
    const tintTarget = baseBrightness + highlightBoost * 0.2;
    baseMat.color.setRGB(tintTarget, tintTarget, tintTarget);
    overlayMat.color.setRGB(tintTarget, tintTarget, tintTarget);
    capeMat.color.setRGB(tintTarget, tintTarget, tintTarget);

    const emissiveVal = highlightBoost > 0 ? highlightBoost * 0.08 : 0;
    baseMat.emissive.setRGB(emissiveVal, emissiveVal, emissiveVal);
    overlayMat.emissive.setRGB(emissiveVal, emissiveVal, emissiveVal);
  };

  return {
    root,
    headPivot,
    bodyPivot,
    rightArmPivot,
    leftArmPivot,
    rightLegPivot,
    leftLegPivot,
    capePivot,
    hitboxMesh,
    updateAnimation,
    setSkin: applySkinTexture,
    setOuterLayersVisible: (visible: boolean) => {
      userOuterLayersVisible = visible;
      syncOuterLayerVisibility();
    },
    setCastShadow: applyShadowSetting,
    setHitboxMemberUuid: (uuid: string) => {
      hitboxMesh.userData.memberUuid = uuid;
    },
    dispose: () => {
      alive = false;
      baseMat.dispose();
      overlayMat.dispose();
      capeMat.dispose();
      fallbackTex.dispose();
    },
  };
}
