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
    summary: 'Crimson distortion, fractured prism reflections and chaotic cadence.',
  },
  darkness: {
    accent: '#61516E',
    secondary: '#1B1622',
    glow: '#9A88AB',
    summary: 'Shadow absorption, creeping dark tendrils and eclipsing perimeter light.',
  },
  ender: {
    accent: '#9D4EDD',
    secondary: '#3C1373',
    glow: '#C77DFF',
    summary: 'Violet dimensional fractures and suspended obsidian fragments.',
  },
  breeze: {
    accent: '#8CD9BE',
    secondary: '#264E44',
    glow: '#BCEEE0',
    summary: 'Silver-green wind ribbons and crisp aerodynamic particle updrafts.',
  },
  fire: {
    accent: '#FF642E',
    secondary: '#7C1E0B',
    glow: '#FFA375',
    summary: 'Minecraft lava ember resonance and ascending thermal distortion.',
  },
  velocity: {
    accent: '#79CFFF',
    secondary: '#12466B',
    glow: '#BEE8FF',
    summary: 'Electric cyan directional trails and high-impulse energy vectors.',
  },
  health: {
    accent: '#E84C68',
    secondary: '#107855',
    glow: '#FF8DA4',
    summary: 'Controlled emerald and crimson rhythmic vitality illumination.',
  },
  invin: {
    accent: '#E6BB55',
    secondary: '#7B8494',
    glow: '#FAE19C',
    summary: 'Gilded gold and platinum protective structures with sharp specular rims.',
  },
  ocean: {
    accent: '#287DD9',
    secondary: '#0B3663',
    glow: '#6FB4FF',
    summary: 'Deep blue water caustics, fluid refraction and suspended particles.',
  },
};

export const ARCHIVE_CORRUPTIONS: CorruptionArchiveItem[] =
  CORRUPTION_ENTRIES.map((entry, idx) => {
    const assetId = `rivalz:corruption/${entry.id}`;
    const resolvedPath = minecraftAssetEngine.getSpriteUrl(assetId) || entry.iconPath;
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
export const ARCHIVE_TOTAL_VIRTUAL = ARCHIVE_COUNT * ARCHIVE_VIRTUAL_COPIES; // 27 slots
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
 * Precomputed integral of screenScale(u, U) sampled in 2px increments up to uMax,
 * guaranteeing distant artifacts pack tighter organically instead of linear spacing.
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
export function normalizeScrollPair(s: number, T: number): { s: number; T: number } {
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
export function shortestLoopDelta(currentS: number, targetModIndex: number): number {
  const curMod = ((currentS % ARCHIVE_COUNT) + ARCHIVE_COUNT) % ARCHIVE_COUNT;
  const targetMod = ((targetModIndex % ARCHIVE_COUNT) + ARCHIVE_COUNT) % ARCHIVE_COUNT;
  let delta = targetMod - curMod;
  if (delta > ARCHIVE_COUNT * 0.5) delta -= ARCHIVE_COUNT;
  if (delta < -ARCHIVE_COUNT * 0.5) delta += ARCHIVE_COUNT;
  return delta;
}

/** Frame-rate independent damping matching exact Leon Vasari specification */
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

  // 90-degree-inspired profile rotation unfolding smoothly into center frontal view
  const sideYaw = r === 0 ? 0 : -Math.sign(r) * Math.PI * 0.43;
  const yaw = (1 - open) * sideYaw;

  const brightness = 0.24 + 0.76 * Math.pow(sc, 1.35);
  const itemIndex = ((virtualIndex % ARCHIVE_COUNT) + ARCHIVE_COUNT) % ARCHIVE_COUNT;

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
