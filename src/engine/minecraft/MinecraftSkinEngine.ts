import * as THREE from 'three';
import type { PlayerSkinContract, SkinModelVariant } from '../../types/rivalzCore';
import { sanitizeSafeAssetUrl } from '../../utils/security';
import { RIVALZ_CORE_CONFIG } from '../../services/rivalzContractConfig';

export type CharacterPoseMode =
  | 'standing_idle'
  | 'selected_inspect'
  | 'combat_pose';

export interface MinecraftSkinRigHandle {
  root: THREE.Group;
  headPivot: THREE.Group;
  bodyPivot: THREE.Group;
  rightArmPivot: THREE.Group;
  leftArmPivot: THREE.Group;
  rightLegPivot: THREE.Group;
  leftLegPivot: THREE.Group;
  updateAnimation: (opts: {
    elapsedSec: number;
    dt: number;
    pose: CharacterPoseMode;
    pointerX?: number;
    pointerY?: number;
    subdued?: boolean;
  }) => void;
  setSkin: (skin: PlayerSkinContract) => void;
  dispose: () => void;
}

const SKIN_TEXTURE_CACHE = new Map<string, Promise<THREE.Texture>>();
const SKIN_CANVAS_CACHE = new Map<string, Promise<HTMLCanvasElement>>();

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

export function loadCachedMinecraftSkinCanvas(
  skin: PlayerSkinContract,
): Promise<HTMLCanvasElement> {
  const safeUrl = sanitizeSafeAssetUrl(skin.skinUrl, RIVALZ_CORE_CONFIG.apiBaseUrl);
  const cacheKey = safeUrl || `fallback:${skin.uuid || skin.username}`;
  const existing = SKIN_CANVAS_CACHE.get(cacheKey);
  if (existing) return existing;

  const promise = new Promise<HTMLCanvasElement>((resolve) => {
    if (!safeUrl || typeof Image === 'undefined') {
      resolve(createFallbackSkinCanvas(skin.uuid || skin.username));
      return;
    }
    const img = new Image();
    img.crossOrigin = 'anonymous';
    let settled = false;
    const timeout = window.setTimeout(() => {
      if (!settled) {
        settled = true;
        resolve(createFallbackSkinCanvas(skin.uuid || skin.username));
      }
    }, 4000);

    img.onload = () => {
      if (settled) return;
      settled = true;
      window.clearTimeout(timeout);
      try {
        resolve(normalizeSkinImageTo64x64Canvas(img));
      } catch {
        resolve(createFallbackSkinCanvas(skin.uuid || skin.username));
      }
    };

    img.onerror = () => {
      if (settled) return;
      settled = true;
      window.clearTimeout(timeout);
      resolve(createFallbackSkinCanvas(skin.uuid || skin.username));
    };

    img.src = safeUrl;
  });

  SKIN_CANVAS_CACHE.set(cacheKey, promise);
  return promise;
}

export function loadCachedMinecraftSkinTexture(
  skin: PlayerSkinContract,
): Promise<THREE.Texture> {
  const safeUrl = sanitizeSafeAssetUrl(skin.skinUrl, RIVALZ_CORE_CONFIG.apiBaseUrl);
  const cacheKey = safeUrl || `fallback:${skin.uuid || skin.username}`;
  const existing = SKIN_TEXTURE_CACHE.get(cacheKey);
  if (existing) return existing;

  const promise = loadCachedMinecraftSkinCanvas(skin).then((canvas) => {
    const tex = new THREE.CanvasTexture(canvas);
    return configureMinecraftTexture(tex);
  });

  SKIN_TEXTURE_CACHE.set(cacheKey, promise);
  return promise;
}

/**
 * Exact Mojang 64x64 skin UV mapping onto Three.js BoxGeometry.
 */
function applyBoxSkinUVs64(
  geo: THREE.BoxGeometry,
  u: number,
  v: number,
  w: number,
  h: number,
  d: number,
): THREE.BoxGeometry {
  const texW = 64;
  const texH = 64;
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
 * Builds an articulated Steve (4px arms) or Alex (3px arms) Minecraft player rig
 * with crisp alpha-cutout overlays, nearest-neighbor filtering, grounded feet at y=0,
 * and smooth damped motion without floating or clipping.
 */
export function createMinecraftSkinRig(opts: {
  skin: PlayerSkinContract;
  blockUnit?: number;
  initialPose?: CharacterPoseMode;
}): MinecraftSkinRigHandle {
  const unit = opts.blockUnit ?? 0.92;
  const px = unit / 16; // 32px = 2 blocks tall = ~1.84 units
  const model: SkinModelVariant = opts.skin.model === 'alex' ? 'alex' : 'steve';
  const armW = model === 'alex' ? 3 : 4;

  const root = new THREE.Group();
  const bodyPivot = new THREE.Group();
  root.add(bodyPivot);

  const fallbackTex = createFallbackSkinTexture(
    opts.skin.uuid || opts.skin.username,
  );
  const ownedGeos: THREE.BufferGeometry[] = [];
  const trackGeo = <T extends THREE.BufferGeometry>(g: T): T => {
    ownedGeos.push(g);
    return g;
  };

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

  let alive = true;
  const applySkinTexture = (skinContract: PlayerSkinContract) => {
    void loadCachedMinecraftSkinTexture(skinContract).then((tex) => {
      if (!alive) return;
      baseMat.map = tex;
      baseMat.needsUpdate = true;
      overlayMat.map = tex;
      overlayMat.needsUpdate = true;
    });
  };
  applySkinTexture(opts.skin);

  // Right Leg (-2px) + Right Pants Overlay
  const rightLegPivot = new THREE.Group();
  rightLegPivot.position.set(-2 * px, 12 * px, 0);
  const rightLeg = new THREE.Mesh(
    trackGeo(
      applyBoxSkinUVs64(new THREE.BoxGeometry(4 * px, 12 * px, 4 * px), 0, 16, 4, 12, 4),
    ),
    baseMat,
  );
  rightLeg.position.y = -6 * px;
  rightLeg.castShadow = true;
  rightLeg.receiveShadow = true;
  const rightPants = new THREE.Mesh(
    trackGeo(
      applyBoxSkinUVs64(new THREE.BoxGeometry(4.5 * px, 12.5 * px, 4.5 * px), 0, 32, 4, 12, 4),
    ),
    overlayMat,
  );
  rightPants.position.y = -6 * px;
  rightPants.castShadow = true;
  rightLegPivot.add(rightLeg, rightPants);
  bodyPivot.add(rightLegPivot);

  // Left Leg (+2px) + Left Pants Overlay
  const leftLegPivot = new THREE.Group();
  leftLegPivot.position.set(2 * px, 12 * px, 0);
  const leftLeg = new THREE.Mesh(
    trackGeo(
      applyBoxSkinUVs64(new THREE.BoxGeometry(4 * px, 12 * px, 4 * px), 16, 48, 4, 12, 4),
    ),
    baseMat,
  );
  leftLeg.position.y = -6 * px;
  leftLeg.castShadow = true;
  leftLeg.receiveShadow = true;
  const leftPants = new THREE.Mesh(
    trackGeo(
      applyBoxSkinUVs64(new THREE.BoxGeometry(4.5 * px, 12.5 * px, 4.5 * px), 0, 48, 4, 12, 4),
    ),
    overlayMat,
  );
  leftPants.position.y = -6 * px;
  leftPants.castShadow = true;
  leftLegPivot.add(leftLeg, leftPants);
  bodyPivot.add(leftLegPivot);

  // Torso + Jacket Overlay
  const torso = new THREE.Mesh(
    trackGeo(
      applyBoxSkinUVs64(new THREE.BoxGeometry(8 * px, 12 * px, 4 * px), 16, 16, 8, 12, 4),
    ),
    baseMat,
  );
  torso.position.set(0, 18 * px, 0);
  torso.castShadow = true;
  torso.receiveShadow = true;
  const jacket = new THREE.Mesh(
    trackGeo(
      applyBoxSkinUVs64(new THREE.BoxGeometry(8.5 * px, 12.5 * px, 4.5 * px), 16, 32, 8, 12, 4),
    ),
    overlayMat,
  );
  jacket.position.set(0, 18 * px, 0);
  jacket.castShadow = true;
  bodyPivot.add(torso, jacket);

  // Head + Hat Overlay
  const headPivot = new THREE.Group();
  headPivot.position.set(0, 24 * px, 0);
  const head = new THREE.Mesh(
    trackGeo(
      applyBoxSkinUVs64(new THREE.BoxGeometry(8 * px, 8 * px, 8 * px), 0, 0, 8, 8, 8),
    ),
    baseMat,
  );
  head.position.set(0, 4 * px, 0);
  head.castShadow = true;
  head.receiveShadow = true;
  const hat = new THREE.Mesh(
    trackGeo(
      applyBoxSkinUVs64(new THREE.BoxGeometry(8.9 * px, 8.9 * px, 8.9 * px), 32, 0, 8, 8, 8),
    ),
    overlayMat,
  );
  hat.position.set(0, 4 * px, 0);
  hat.castShadow = true;
  headPivot.add(head, hat);
  bodyPivot.add(headPivot);

  // Right Arm + Right Sleeve (4px Steve / 3px Alex) flush against torso side
  const armPivotX = (4 + armW / 2) * px;
  const rightArmPivot = new THREE.Group();
  rightArmPivot.position.set(-armPivotX, 22 * px, 0);
  const rightArm = new THREE.Mesh(
    trackGeo(
      applyBoxSkinUVs64(
        new THREE.BoxGeometry(armW * px, 12 * px, 4 * px),
        40,
        16,
        armW,
        12,
        4,
      ),
    ),
    baseMat,
  );
  rightArm.position.y = -4 * px;
  rightArm.castShadow = true;
  rightArm.receiveShadow = true;
  const rightSleeve = new THREE.Mesh(
    trackGeo(
      applyBoxSkinUVs64(
        new THREE.BoxGeometry((armW + 0.5) * px, 12.5 * px, 4.5 * px),
        40,
        32,
        armW,
        12,
        4,
      ),
    ),
    overlayMat,
  );
  rightSleeve.position.y = -4 * px;
  rightSleeve.castShadow = true;
  rightArmPivot.add(rightArm, rightSleeve);
  bodyPivot.add(rightArmPivot);

  // Left Arm + Left Sleeve
  const leftArmPivot = new THREE.Group();
  leftArmPivot.position.set(armPivotX, 22 * px, 0);
  const leftArm = new THREE.Mesh(
    trackGeo(
      applyBoxSkinUVs64(
        new THREE.BoxGeometry(armW * px, 12 * px, 4 * px),
        32,
        48,
        armW,
        12,
        4,
      ),
    ),
    baseMat,
  );
  leftArm.position.y = -4 * px;
  leftArm.castShadow = true;
  leftArm.receiveShadow = true;
  const leftSleeve = new THREE.Mesh(
    trackGeo(
      applyBoxSkinUVs64(
        new THREE.BoxGeometry((armW + 0.5) * px, 12.5 * px, 4.5 * px),
        48,
        48,
        armW,
        12,
        4,
      ),
    ),
    overlayMat,
  );
  leftSleeve.position.y = -4 * px;
  leftSleeve.castShadow = true;
  leftArmPivot.add(leftArm, leftSleeve);
  bodyPivot.add(leftArmPivot);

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
  };

  const updateAnimation: MinecraftSkinRigHandle['updateAnimation'] = ({
    elapsedSec,
    dt,
    pose,
    pointerX = 0,
    pointerY = 0,
    subdued = false,
  }) => {
    const safeDt = Math.min(0.05, Math.max(0.001, dt));
    const breath = Math.sin(elapsedSec * 1.65);
    const sway = Math.sin(elapsedSec * 0.95);

    let tLegX = 0.03 + breath * 0.012;
    let tRightArmX = -0.05 + breath * 0.025;
    let tLeftArmX = 0.05 - breath * 0.025;
    let tRightArmZ = 0.045 + Math.abs(breath) * 0.02;
    let tLeftArmZ = -0.045 - Math.abs(breath) * 0.02;
    let tTorsoRotY = 0.06 + sway * 0.035;

    if (pose === 'selected_inspect') {
      tLegX = 0.06;
      tRightArmX = -0.22 + breath * 0.035;
      tLeftArmX = 0.1 - breath * 0.025;
      tRightArmZ = 0.09;
      tLeftArmZ = -0.07;
      tTorsoRotY = 0.12 + sway * 0.03;
    } else if (pose === 'combat_pose') {
      tLegX = 0.22;
      tRightArmX = -0.76 + Math.sin(elapsedSec * 2.1) * 0.05;
      tLeftArmX = -0.38;
      tRightArmZ = 0.14;
      tLeftArmZ = -0.16;
      tTorsoRotY = -0.2;
    }

    // Keep soles grounded on y=0 regardless of stride angle
    const strideDrop = 12 * px * (1 - Math.cos(Math.abs(tLegX)));
    const tBodyY = -strideDrop;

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

    bodyPivot.position.y = animState.bodyY;
    bodyPivot.rotation.y = animState.torsoRotY;

    rightLegPivot.rotation.set(animState.legX, 0, 0);
    leftLegPivot.rotation.set(-animState.legX * 0.85, 0, 0);

    rightArmPivot.rotation.set(animState.rightArmX, 0, animState.rightArmZ);
    leftArmPivot.rotation.set(animState.leftArmX, 0, animState.leftArmZ);
    headPivot.rotation.set(animState.headX, animState.headY, 0);

    // Subtle tonal attenuation for background team members without purple tint
    const tintTarget = subdued ? 0.68 : 1.0;
    baseMat.color.setRGB(tintTarget, tintTarget, tintTarget);
    overlayMat.color.setRGB(tintTarget, tintTarget, tintTarget);
  };

  return {
    root,
    headPivot,
    bodyPivot,
    rightArmPivot,
    leftArmPivot,
    rightLegPivot,
    leftLegPivot,
    updateAnimation,
    setSkin: applySkinTexture,
    dispose: () => {
      alive = false;
      ownedGeos.forEach((g) => g.dispose());
      baseMat.dispose();
      overlayMat.dispose();
      fallbackTex.dispose();
    },
  };
}
