export interface SpatialArchiveConfig {
  totalItems: number;
  arcRadius: number;
  angularSpacing: number;
  visibleRadius: number;
  verticalDroop: number;
  centerForwardPush: number;
}

export interface SpatialSlotPose {
  itemIndex: number;
  relOffset: number;
  absOffset: number;
  centerWeight: number;
  worldX: number;
  worldY: number;
  worldZ: number;
  facingYaw: number;
  scale: number;
  brightness: number;
  visible: boolean;
}

export const DEFAULT_ARCHIVE_CONFIG: SpatialArchiveConfig = {
  totalItems: 33,
  arcRadius: 10.2,
  angularSpacing: 0.295,
  visibleRadius: 4,
  verticalDroop: 0.085,
  centerForwardPush: 0.42,
};

/**
 * Wraps a slot index into [-total/2, +total/2) relative to continuous fractional position `scrollPos`
 * so weapon 33 wraps seamlessly into weapon 01 (and 01 into 33) with zero visual discontinuity.
 */
export function wrappedArchiveOffset(
  slotIndex: number,
  scrollPos: number,
  totalItems: number,
): number {
  if (totalItems <= 0) return 0;
  const half = totalItems * 0.5;
  let rel = (slotIndex - scrollPos) % totalItems;
  if (rel < -half) rel += totalItems;
  if (rel >= half) rel -= totalItems;
  if (rel < -half) rel += totalItems;
  return rel;
}

export function normalizeArchiveIndex(index: number, totalItems: number): number {
  if (totalItems <= 0) return 0;
  return ((Math.round(index) % totalItems) + totalItems) % totalItems;
}

/**
 * Computes the shortest signed offset along the circular 33-weapon ribbon from `currentTarget`
 * to a destination integer `targetItemIndex`.
 */
export function shortestCircularTarget(
  currentTarget: number,
  targetItemIndex: number,
  totalItems: number,
): number {
  if (totalItems <= 0) return 0;
  const curMod = ((currentTarget % totalItems) + totalItems) % totalItems;
  const destMod = ((targetItemIndex % totalItems) + totalItems) % totalItems;
  let delta = destMod - curMod;
  if (delta > totalItems * 0.5) delta -= totalItems;
  if (delta < -totalItems * 0.5) delta += totalItems;
  return currentTarget + delta;
}

/**
 * Smooth frame-rate-independent damping from current position toward target.
 */
export function dampArchiveScroll(
  current: number,
  target: number,
  deltaSec: number,
  isDragging: boolean,
): number {
  const dt = Math.min(Math.max(deltaSec, 0), 0.05);
  const stiffness = isDragging ? 18.0 : 6.4;
  return current + (target - current) * (1 - Math.exp(-stiffness * dt));
}

/**
 * Projects a single weapon slot onto the continuous spatial curved ribbon.
 */
export function evaluateSpatialSlot(
  slotIndex: number,
  scrollPos: number,
  config: SpatialArchiveConfig,
  isMobile: boolean,
): SpatialSlotPose {
  const rel = wrappedArchiveOffset(slotIndex, scrollPos, config.totalItems);
  const absRel = Math.abs(rel);

  // Smooth Gaussian-like bell curve emphasizing the center exhibition weapon
  const centerWeight = Math.exp(-absRel * absRel * 1.45);
  const effectiveRadius = isMobile ? config.arcRadius * 0.78 : config.arcRadius;
  const effectiveSpacing = isMobile
    ? config.angularSpacing * 0.86
    : config.angularSpacing;

  const theta = rel * effectiveSpacing;
  const worldX = Math.sin(theta) * effectiveRadius;
  const arcDepth = (1 - Math.cos(theta)) * effectiveRadius * 1.18;
  const worldZ =
    centerWeight * config.centerForwardPush - arcDepth - absRel * 0.42;
  const worldY =
    centerWeight * 0.06 - Math.pow(absRel, 1.32) * config.verticalDroop;

  const baseScale = isMobile ? 1.12 : 1.28;
  const wingFalloff = Math.max(0.46, 0.94 - absRel * 0.145);
  const scale = baseScale * (0.68 * wingFalloff + 0.36 * centerWeight);

  // Subtle inward perspective bank along the curve while centerpiece faces camera
  const facingYaw = -theta * 0.52 * (1 - centerWeight * 0.7);

  // Deep atmospheric dim for distant slots so the active weapon dominates negative space
  const brightness = Math.max(0.18, 0.24 + centerWeight * 0.76 - absRel * 0.09);

  const visible = absRel <= config.visibleRadius + 0.55;

  return {
    itemIndex: slotIndex,
    relOffset: rel,
    absOffset: absRel,
    centerWeight,
    worldX,
    worldY,
    worldZ,
    facingYaw,
    scale,
    brightness,
    visible,
  };
}

export class SpatialArchiveEngine {
  public scrollPos = 0;
  public targetPos = 0;
  public velocity = 0;
  public isDragging = false;
  public config: SpatialArchiveConfig;

  private lastDraggedAt = 0;

  constructor(initialIndex = 0, config: Partial<SpatialArchiveConfig> = {}) {
    this.config = { ...DEFAULT_ARCHIVE_CONFIG, ...config };
    this.scrollPos = initialIndex;
    this.targetPos = initialIndex;
  }

  public get activeIndex(): number {
    return normalizeArchiveIndex(this.targetPos, this.config.totalItems);
  }

  public get settledIndex(): number {
    return normalizeArchiveIndex(this.scrollPos, this.config.totalItems);
  }

  public setTotalItems(total: number, preserveIndex = 0): void {
    this.config.totalItems = Math.max(1, total);
    this.scrollPos = normalizeArchiveIndex(preserveIndex, this.config.totalItems);
    this.targetPos = this.scrollPos;
    this.velocity = 0;
  }

  public beginDrag(): void {
    this.isDragging = true;
    this.velocity = 0;
    this.lastDraggedAt = performance.now();
  }

  public dragByPixels(deltaPx: number, viewportWidth: number): void {
    const pxPerStep = Math.max(110, Math.min(220, viewportWidth * 0.16));
    const deltaSlots = -deltaPx / pxPerStep;
    this.targetPos += deltaSlots;
    this.velocity = deltaSlots * 26;
    this.lastDraggedAt = performance.now();
  }

  public endDrag(): void {
    this.isDragging = false;
    // Apply subtle inertia & magnetic snap to nearest integer slot
    const projected = this.targetPos + this.velocity * 0.085;
    this.targetPos = Math.round(projected);
    this.velocity *= 0.25;
  }

  public stepOffset(deltaSlots: number): number {
    const currentRounded = Math.round(this.targetPos);
    this.targetPos = currentRounded + deltaSlots;
    this.velocity = deltaSlots * 8;
    return this.activeIndex;
  }

  public snapToWeaponIndex(itemIndex: number): void {
    this.targetPos = shortestCircularTarget(
      this.targetPos,
      itemIndex,
      this.config.totalItems,
    );
  }

  public setImmediateIndex(itemIndex: number): void {
    const idx = normalizeArchiveIndex(itemIndex, this.config.totalItems);
    this.scrollPos = idx;
    this.targetPos = idx;
    this.velocity = 0;
  }

  public tick(deltaSec: number): {
    scrollPos: number;
    velocity: number;
    activeIndex: number;
    settledIndex: number;
  } {
    const prev = this.scrollPos;
    this.scrollPos = dampArchiveScroll(
      this.scrollPos,
      this.targetPos,
      deltaSec,
      this.isDragging,
    );

    const dt = Math.max(0.001, Math.min(deltaSec, 0.05));
    const instantVel = (this.scrollPos - prev) / dt;
    this.velocity = this.velocity * 0.72 + instantVel * 0.28;

    // Gentle magnetic snap if wheel left fractional residual without dragging
    if (!this.isDragging && performance.now() - this.lastDraggedAt > 140) {
      const nearest = Math.round(this.targetPos);
      this.targetPos += (nearest - this.targetPos) * (1 - Math.exp(-8 * dt));
    }

    // Keep unbounded continuous float centered near [-total, 2*total) without visual glitch
    const n = this.config.totalItems;
    if (n > 0) {
      while (this.scrollPos >= n * 2 && this.targetPos >= n * 2) {
        this.scrollPos -= n;
        this.targetPos -= n;
      }
      while (this.scrollPos < -n && this.targetPos < -n) {
        this.scrollPos += n;
        this.targetPos += n;
      }
    }

    return {
      scrollPos: this.scrollPos,
      velocity: this.velocity,
      activeIndex: this.activeIndex,
      settledIndex: this.settledIndex,
    };
  }
}
