import * as THREE from 'three';
import {
  CORRUPTION_ENTRIES,
  type CorruptionChoreographyKind,
  type CorruptionEntry,
} from '../../../data/corruptionRegistry';
import { minecraftAssetEngine } from '../../../engine/minecraft/MinecraftAssetRegistry';

export interface CorruptionArchiveItem {
  index: number;
  id: CorruptionChoreographyKind;
  assetId: string;
  name: string;
  epithet: string;
  texturePath: string;
  accentHex: string;
  secondaryHex: string;
  glowHex: string;
  atmosphereSummary: string;
  verifiedMechanics: CorruptionEntry['verifiedMechanics'];
}

const ARCHIVE_IDENTITY_MAP: Record<
  CorruptionChoreographyKind,
  { accent: string; secondary: string; glow: string; summary: string }
> = {
  clown: {
    accent: '#DC3545',
    secondary: '#6B1225',
    glow: '#FF7082',
    summary:
      'Crimson distortion, fragmented prism reflections and irregular visual cadence.',
  },
  darkness: {
    accent: '#61516E',
    secondary: '#1B1622',
    glow: '#9A88AB',
    summary:
      'Shadow absorption, drifting dark tendrils and eclipsing perimeter light.',
  },
  ender: {
    accent: '#9D4EDD',
    secondary: '#3C1373',
    glow: '#C77DFF',
    summary:
      'Violet dimensional fractures and suspended obsidian fragments.',
  },
  breeze: {
    accent: '#8CD9BE',
    secondary: '#264E44',
    glow: '#BCEEE0',
    summary:
      'Silver-green wind ribbons and crisp aerodynamic particle movement.',
  },
  fire: {
    accent: '#FF642E',
    secondary: '#7C1E0B',
    glow: '#FFA375',
    summary:
      'Minecraft lava thermal glow, rising embers and radiant heat distortion.',
  },
  velocity: {
    accent: '#79CFFF',
    secondary: '#12466B',
    glow: '#BEE8FF',
    summary:
      'Electric cyan directional trails and accelerated energy vectors.',
  },
  health: {
    accent: '#E84C68',
    secondary: '#107855',
    glow: '#FF8DA4',
    summary:
      'Controlled emerald and crimson rhythmic vitality illumination.',
  },
  invin: {
    accent: '#E6BB55',
    secondary: '#7B8494',
    glow: '#FAE19C',
    summary:
      'Gold and platinum protective structures with sharp metallic highlights.',
  },
  ocean: {
    accent: '#287DD9',
    secondary: '#0B3663',
    glow: '#6FB4FF',
    summary:
      'Deep blue water caustics, fluid distortion and suspended ocean motes.',
  },
};

export const ARCHIVE_CORRUPTIONS: CorruptionArchiveItem[] =
  CORRUPTION_ENTRIES.map((entry, idx) => {
    const assetId = `rivalz:corruption/${entry.id}`;
    const resolvedPath =
      minecraftAssetEngine.getSpriteUrl(assetId) || entry.iconPath;
    const identity = ARCHIVE_IDENTITY_MAP[entry.id];

    return {
      index: idx,
      id: entry.id,
      assetId,
      name: entry.name,
      epithet: entry.epithet,
      texturePath: resolvedPath,
      accentHex: identity.accent,
      secondaryHex: identity.secondary,
      glowHex: identity.glow,
      atmosphereSummary: identity.summary,
      verifiedMechanics: entry.verifiedMechanics,
    };
  });

export const ARCHIVE_COUNT = ARCHIVE_CORRUPTIONS.length; // 9 unique Corruptions
export const ARCHIVE_VIRTUAL_COPIES = 3;
export const ARCHIVE_TOTAL_VIRTUAL = ARCHIVE_COUNT * ARCHIVE_VIRTUAL_COPIES; // 27 positions
export const ARCHIVE_PERSPECTIVE = 1400;

export function smoothstep(t: number): number {
  const clamped = Math.max(0, Math.min(1, t));
  return clamped * clamped * (3 - 2 * clamped);
}

export function centerExpansion(r: number): number {
  if (Math.abs(r) < 1) {
    return (r + Math.sin(Math.PI * r) / Math.PI) / 2;
  }
  return Math.sign(r) * 0.5;
}

export function arcLength(r: number, ws: number, d: number, gap: number): number {
  return r * (ws + gap) + (d - ws + 1.4 * gap) * centerExpansion(r);
}

export function screenScale(u: number, U: number): number {
  return 1 / (1 + Math.pow(Math.abs(u) / Math.max(1, U), 1.6));
}

/**
 * Precomputed integral of screenScale(u, U) sampled in 2px increments.
 * Distant artifacts pack tighter naturally along the curved spatial arc.
 */
export class IntegratedScreenXTable {
  private readonly step = 2;
  private readonly values: Float64Array;
  public readonly depthFalloff: number;

  constructor(U: number, maxU = 12000) {
    this.depthFalloff = Math.max(40, U);
    const numSamples = Math.ceil(maxU / this.step) + 1;
    this.values = new Float64Array(numSamples);
    this.values[0] = 0;

    let prevS = screenScale(0, this.depthFalloff);
    for (let i = 1; i < numSamples; i++) {
      const currU = i * this.step;
      const currS = screenScale(currU, this.depthFalloff);
      this.values[i] = this.values[i - 1] + 0.5 * (prevS + currS) * this.step;
      prevS = currS;
    }
  }

  public sample(u: number): number {
    const absU = Math.abs(u);
    const maxIdx = this.values.length - 1;
    const fIdx = absU / this.step;
    let integral: number;

    if (fIdx >= maxIdx) {
      const tailU = maxIdx * this.step;
      integral =
        this.values[maxIdx] +
        (absU - tailU) * screenScale((absU + tailU) * 0.5, this.depthFalloff);
    } else {
      const i0 = Math.floor(fIdx);
      const frac = fIdx - i0;
      const v0 = this.values[i0];
      const v1 = this.values[i0 + 1] ?? v0;
      integral = v0 + (v1 - v0) * frac;
    }

    return u < 0 ? -integral : integral;
  }
}

/** Wrap a virtual offset r strictly into [-13.5, 13.5) */
export function wrapRelativeIndex(
  virtualIndex: number,
  currentS: number,
  totalVirtual = ARCHIVE_TOTAL_VIRTUAL,
): number {
  const half = totalVirtual * 0.5; // 13.5
  let r = (virtualIndex - currentS) % totalVirtual;
  if (r < -half) r += totalVirtual;
  if (r >= half) r -= totalVirtual;
  if (r < -half) r += totalVirtual;
  return r;
}

/** Periodically normalize s and T into [9, 18) middle copy band to prevent float drift */
export function normalizeScrollPair(
  s: number,
  T: number,
): { s: number; T: number } {
  let nextS = s;
  let nextT = T;
  const minBand = ARCHIVE_COUNT; // 9
  const maxBand = ARCHIVE_COUNT * 2; // 18
  while (nextS >= maxBand && nextT >= maxBand) {
    nextS -= ARCHIVE_COUNT;
    nextT -= ARCHIVE_COUNT;
  }
  while (nextS < minBand && nextT < minBand) {
    nextS += ARCHIVE_COUNT;
    nextT += ARCHIVE_COUNT;
  }
  return { s: nextS, T: nextT };
}

/** Shortest modular delta along the 9-Corruption circular loop (-4.5 .. +4.5) */
export function shortestLoopDelta(
  currentS: number,
  targetModIndex: number,
): number {
  const curMod = ((currentS % ARCHIVE_COUNT) + ARCHIVE_COUNT) % ARCHIVE_COUNT;
  const targetMod =
    ((targetModIndex % ARCHIVE_COUNT) + ARCHIVE_COUNT) % ARCHIVE_COUNT;
  let delta = targetMod - curMod;
  if (delta > ARCHIVE_COUNT * 0.5) delta -= ARCHIVE_COUNT;
  if (delta < -ARCHIVE_COUNT * 0.5) delta += ARCHIVE_COUNT;
  return delta;
}

/** Frame-rate independent damping matching Leon Vasari specification */
export function dampArchivePosition(
  s: number,
  T: number,
  deltaTime: number,
  dragging: boolean,
): number {
  const dt = Math.min(Math.max(deltaTime, 0), 0.05);
  const damping = dragging ? 18 : 5.2;
  return s + (T - s) * (1 - Math.exp(-damping * dt));
}

export interface ArchiveProjectedSlot {
  virtualIndex: number;
  itemIndex: number;
  r: number;
  open: number;
  u: number;
  sc: number;
  k: number;
  screenX: number;
  screenY: number;
  screenZ: number;
  worldX: number;
  worldY: number;
  worldZ: number;
  yaw: number;
  brightness: number;
  visible: boolean;
}

export interface ArchiveProjectionParams {
  H: number;
  U: number;
  ws: number;
  d: number;
  gap: number;
  P?: number;
  camDist: number;
  pxToWorld: number;
}

export function buildArchiveParams(
  viewportWidth: number,
  viewportHeight: number,
  isMobile: boolean,
  fovDeg: number,
  camDist: number,
): ArchiveProjectionParams {
  const safeW = Math.max(320, viewportWidth);
  const safeH = Math.max(360, viewportHeight);
  const H = isMobile
    ? Math.max(142, Math.min(186, safeH * 0.34))
    : Math.max(190, Math.min(254, safeH * 0.4));
  const U = H * (isMobile ? 1.05 : 1.3);
  const d = H;
  const ws = H * (isMobile ? 0.42 : 0.48);
  const gap = H * (isMobile ? 0.14 : 0.18);

  const fovRad = THREE.MathUtils.degToRad(fovDeg);
  const worldVisibleH = 2 * camDist * Math.tan(fovRad * 0.5);
  const pxToWorld = worldVisibleH / safeH;

  // Ensure side span looks expansive on ultra-wide viewports while staying bounded on 390px mobile
  const spanScale = isMobile
    ? Math.min(1, safeW / 410)
    : Math.max(0.88, Math.min(1.16, safeW / 1340));

  return {
    H,
    U,
    ws: ws * spanScale,
    d,
    gap: gap * spanScale,
    P: ARCHIVE_PERSPECTIVE,
    camDist,
    pxToWorld,
  };
}

export function computeArchiveSlotTransform(
  virtualIndex: number,
  currentS: number,
  lift: number,
  table: IntegratedScreenXTable,
  params: ArchiveProjectionParams,
): ArchiveProjectedSlot {
  const P = params.P ?? ARCHIVE_PERSPECTIVE;
  const { H, U, ws, d, gap, camDist, pxToWorld } = params;

  const r = wrapRelativeIndex(virtualIndex, currentS, ARCHIVE_TOTAL_VIRTUAL);
  const open = smoothstep(Math.max(0, 1 - Math.abs(r)));
  const u = arcLength(r, ws, d, gap);
  const sc = screenScale(u, U);
  const k = 1 / Math.max(0.03, sc);

  const screenZ = P * (1 - k) + open * H * 0.1;
  const screenX = table.sample(u) * k;
  const screenY =
    (H * 0.5 * (1 - sc) * 0.42 + open * H * 0.012 - lift * H * 0.05) * k;

  // Convert CSS perspective coords (Y-down, focal plane distance P) -> Three.js Y-up world space
  const worldX = screenX * pxToWorld;
  const worldY = -screenY * pxToWorld;
  const worldZ = camDist * (screenZ / P);

  // 90-degree-inspired profile rotation unfolding smoothly into center presentation
  const sideYaw = r === 0 ? 0 : -Math.sign(r) * Math.PI * 0.44;
  const yaw = (1 - open) * sideYaw;

  const brightness = 0.34 + 0.66 * Math.pow(sc, 1.3) + lift * 0.22;
  const itemIndex =
    ((virtualIndex % ARCHIVE_COUNT) + ARCHIVE_COUNT) % ARCHIVE_COUNT;

  return {
    virtualIndex,
    itemIndex,
    r,
    open,
    u,
    sc,
    k,
    screenX,
    screenY,
    screenZ,
    worldX,
    worldY,
    worldZ,
    yaw,
    brightness,
    visible: Math.abs(r) <= 10.5 && sc > 0.055,
  };
}

export interface ScreenBoundingRect {
  left: number;
  top: number;
  width: number;
  height: number;
}

const _projVec = new THREE.Vector3();

/**
 * Projects a 3D world-space mesh/group bounding box onto viewport pixel coordinates
 * for seamless shared-element detail expansion.
 */
export function projectObjectScreenRect(
  object: THREE.Object3D,
  camera: THREE.Camera,
  canvasRect: DOMRect,
  worldHalfExtent = 0.55,
): ScreenBoundingRect {
  object.updateWorldMatrix(true, false);
  const worldCenter = _projVec.setFromMatrixPosition(object.matrixWorld);

  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;

  const corner = new THREE.Vector3();
  for (const sx of [-1, 1]) {
    for (const sy of [-1, 1]) {
      for (const sz of [-1, 1]) {
        corner
          .set(
            worldCenter.x + sx * worldHalfExtent,
            worldCenter.y + sy * worldHalfExtent,
            worldCenter.z + sz * (worldHalfExtent * 0.2),
          )
          .project(camera);

        const px = canvasRect.left + ((corner.x + 1) * 0.5) * canvasRect.width;
        const py = canvasRect.top + ((-corner.y + 1) * 0.5) * canvasRect.height;
        minX = Math.min(minX, px);
        minY = Math.min(minY, py);
        maxX = Math.max(maxX, px);
        maxY = Math.max(maxY, py);
      }
    }
  }

  const width = Math.max(84, Math.min(canvasRect.width * 0.7, maxX - minX));
  const height = Math.max(84, Math.min(canvasRect.height * 0.8, maxY - minY));

  return {
    left: Math.max(0, minX),
    top: Math.max(0, minY),
    width,
    height,
  };
}
