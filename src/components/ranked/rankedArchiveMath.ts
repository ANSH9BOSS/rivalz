import * as THREE from 'three';

export const RANKED_ARCHIVE_PERSPECTIVE = 1400;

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
  return r * (ws + gap) + (d - ws + 1.35 * gap) * centerExpansion(r);
}

export function screenScale(u: number, U: number): number {
  return 1 / (1 + Math.pow(Math.abs(u) / Math.max(1, U), 1.55));
}

export class RankedIntegratedScreenXTable {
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

export function wrapRankRelativeIndex(
  slotIndex: number,
  currentS: number,
  totalCount: number,
): number {
  const half = totalCount * 0.5;
  let r = (slotIndex - currentS) % totalCount;
  if (r < -half) r += totalCount;
  if (r >= half) r -= totalCount;
  if (r < -half) r += totalCount;
  return r;
}

export function shortestRankLoopDelta(
  currentS: number,
  targetIndex: number,
  totalCount: number,
): number {
  const curMod = ((currentS % totalCount) + totalCount) % totalCount;
  const targetMod = ((targetIndex % totalCount) + totalCount) % totalCount;
  let delta = targetMod - curMod;
  if (delta > totalCount * 0.5) delta -= totalCount;
  if (delta < -totalCount * 0.5) delta += totalCount;
  return delta;
}

export function dampRankPosition(
  s: number,
  T: number,
  deltaTime: number,
  dragging: boolean,
): number {
  const dt = Math.min(Math.max(deltaTime, 0), 0.05);
  const damping = dragging ? 18 : 5.8;
  return s + (T - s) * (1 - Math.exp(-damping * dt));
}

export interface RankedArchiveParams {
  H: number;
  U: number;
  ws: number;
  d: number;
  gap: number;
  P: number;
  camDist: number;
  pxToWorld: number;
}

export function buildRankedArchiveParams(
  viewportWidth: number,
  viewportHeight: number,
  isMobile: boolean,
  fovDeg: number,
  camDist: number,
): RankedArchiveParams {
  const safeW = Math.max(320, viewportWidth);
  const safeH = Math.max(360, viewportHeight);
  const H = isMobile
    ? Math.max(150, Math.min(196, safeH * 0.34))
    : Math.max(210, Math.min(276, safeH * 0.42));
  const U = H * (isMobile ? 1.15 : 1.45);
  const d = H;
  const ws = H * (isMobile ? 0.44 : 0.5);
  const gap = H * (isMobile ? 0.14 : 0.19);

  const fovRad = THREE.MathUtils.degToRad(fovDeg);
  const worldVisibleH = 2 * camDist * Math.tan(fovRad * 0.5);
  const pxToWorld = worldVisibleH / safeH;

  const spanScale = isMobile
    ? Math.min(1, safeW / 410)
    : Math.max(0.9, Math.min(1.18, safeW / 1340));

  return {
    H,
    U,
    ws: ws * spanScale,
    d,
    gap: gap * spanScale,
    P: RANKED_ARCHIVE_PERSPECTIVE,
    camDist,
    pxToWorld,
  };
}

export interface RankedProjectedSlot {
  slotIndex: number;
  r: number;
  open: number;
  sc: number;
  worldX: number;
  worldY: number;
  worldZ: number;
  yaw: number;
  brightness: number;
  visible: boolean;
}

export function computeRankedSlotTransform(
  slotIndex: number,
  currentS: number,
  totalCount: number,
  lift: number,
  table: RankedIntegratedScreenXTable,
  params: RankedArchiveParams,
): RankedProjectedSlot {
  const { H, U, ws, d, gap, P, camDist, pxToWorld } = params;
  const r = wrapRankRelativeIndex(slotIndex, currentS, totalCount);
  const open = smoothstep(Math.max(0, 1 - Math.abs(r)));
  const u = arcLength(r, ws, d, gap);
  const sc = screenScale(u, U);
  const k = 1 / Math.max(0.035, sc);

  const screenZ = P * (1 - k) + open * H * 0.12;
  const screenX = table.sample(u) * k;
  const screenY =
    (H * 0.48 * (1 - sc) * 0.36 + open * H * 0.01 - lift * H * 0.045) * k;

  const worldX = screenX * pxToWorld;
  const worldY = -screenY * pxToWorld;
  const worldZ = camDist * (screenZ / P);

  const sideYaw = r === 0 ? 0 : -Math.sign(r) * Math.PI * 0.42;
  const yaw = (1 - open) * sideYaw;
  const brightness = 0.28 + 0.72 * Math.pow(sc, 1.25) + lift * 0.22;

  return {
    slotIndex,
    r,
    open,
    sc,
    worldX,
    worldY,
    worldZ,
    yaw,
    brightness,
    visible: Math.abs(r) <= 10.5 && sc > 0.055,
  };
}
