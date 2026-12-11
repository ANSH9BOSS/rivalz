import * as THREE from 'three';
import type { RecipeAnimationProfile } from '../../data/recipes.data';
import type { PixelSamplePoint } from './VanillaTextureManager';

export type RecipeExperiencePhase =
  | 'ARRIVAL'
  | 'READY'
  | 'CRAFTING_LIFT'
  | 'CRAFTING_CONVERGE'
  | 'CRAFTING_MATERIALIZE'
  | 'CRAFTED'
  | 'INSPECT';

export interface CraftParticleSeed {
  srcX: number;
  srcY: number;
  srcZ: number;
  r: number;
  g: number;
  b: number;
  phaseOffset: number;
  orbitRadius: number;
  sizeMult: number;
}

/**
 * Pooled InstancedMesh GPU fragment particle cloud driven by real texture pixel samples.
 * Used during ingredient switch dissolve/reconstruct and the 17 bespoke crafting sequences.
 */
export class CraftingParticleCloud {
  public readonly mesh: THREE.InstancedMesh;
  private readonly geometry: THREE.BoxGeometry;
  private readonly material: THREE.MeshBasicMaterial;
  private readonly maxInstances: number;
  private seeds: CraftParticleSeed[] = [];
  private readonly dummy = new THREE.Object3D();
  private readonly color = new THREE.Color();

  constructor(maxInstances = 520) {
    this.maxInstances = maxInstances;
    this.geometry = new THREE.BoxGeometry(0.036, 0.036, 0.036);
    this.material = new THREE.MeshBasicMaterial({
      color: '#ffffff',
      transparent: true,
      opacity: 0.96,
      toneMapped: false,
    });
    this.mesh = new THREE.InstancedMesh(
      this.geometry,
      this.material,
      this.maxInstances,
    );
    this.mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.mesh.count = 0;
    this.mesh.frustumCulled = false;
  }

  public seedFromSlotSamples(
    entries: Array<{
      worldX: number;
      worldY: number;
      worldZ: number;
      samples: PixelSamplePoint[];
    }>,
    targetCount = 360,
  ): void {
    const out: CraftParticleSeed[] = [];
    if (entries.length === 0) {
      this.seeds = out;
      this.mesh.count = 0;
      return;
    }

    const cap = Math.min(this.maxInstances, Math.max(40, targetCount));
    const perSlot = Math.max(8, Math.floor(cap / entries.length));

    entries.forEach((entry, eIdx) => {
      const src = entry.samples;
      if (src.length === 0) return;
      const step = Math.max(1, Math.floor(src.length / perSlot));
      let added = 0;
      for (let i = 0; i < src.length && added < perSlot && out.length < cap; i += step) {
        const p = src[i];
        out.push({
          srcX: entry.worldX + p.nx * 0.42,
          srcY: entry.worldY + p.ny * 0.42,
          srcZ: entry.worldZ + ((added % 3) - 1) * 0.03,
          r: p.r,
          g: p.g,
          b: p.b,
          phaseOffset: (i * 0.37 + eIdx * 1.13) % (Math.PI * 2),
          orbitRadius: 0.14 + ((added * 19) % 100) / 280,
          sizeMult: 0.72 + ((added * 7) % 10) * 0.055,
        });
        added++;
      }
    });

    this.seeds = out;
    for (let i = 0; i < out.length; i++) {
      this.color.setRGB(out[i].r, out[i].g, out[i].b);
      this.mesh.setColorAt(i, this.color);
    }
    if (this.mesh.instanceColor) this.mesh.instanceColor.needsUpdate = true;
    this.mesh.count = out.length;
  }

  public update(
    mode: 'hidden' | 'converge' | 'materialize' | 'switch-burst',
    progress: number,
    elapsedSec: number,
    profile: RecipeAnimationProfile,
    forgeCenter: THREE.Vector3,
    outputCenter: THREE.Vector3,
  ): void {
    if (mode === 'hidden' || this.seeds.length === 0) {
      this.mesh.visible = false;
      this.mesh.count = 0;
      return;
    }

    this.mesh.visible = true;
    this.mesh.count = this.seeds.length;
    const t = Math.max(0, Math.min(1, progress));

    for (let i = 0; i < this.seeds.length; i++) {
      const s = this.seeds[i];
      let px = s.srcX;
      let py = s.srcY;
      let pz = s.srcZ;
      let scale = s.sizeMult;

      if (mode === 'switch-burst') {
        const arc = Math.sin(t * Math.PI);
        const angle = s.phaseOffset + t * 4.2;
        px = THREE.MathUtils.lerp(s.srcX, forgeCenter.x + Math.cos(angle) * 0.45, t * 0.65);
        py = s.srcY + arc * 0.28 + Math.sin(elapsedSec * 6 + s.phaseOffset) * 0.03;
        pz = THREE.MathUtils.lerp(s.srcZ, forgeCenter.z + Math.sin(angle) * 0.45, t * 0.65);
        scale *= 1 - t;
      } else if (mode === 'converge') {
        const ease = t * t * (3 - 2 * t);
        const angle = s.phaseOffset + ease * Math.PI * (profile.particleShape === 'spiral' ? 4.2 : 2.6);

        if (profile.particleShape === 'strand') {
          // Crisp straight diagonal weave lines converging to core
          px = THREE.MathUtils.lerp(s.srcX, forgeCenter.x, ease);
          py = THREE.MathUtils.lerp(s.srcY, forgeCenter.y + 0.16, ease) + Math.sin(ease * Math.PI) * 0.14;
          pz = THREE.MathUtils.lerp(s.srcZ, forgeCenter.z, ease);
        } else if (profile.particleShape === 'anvil') {
          // Mechanical orthogonal lock-in
          px = THREE.MathUtils.lerp(s.srcX, forgeCenter.x, ease);
          py = THREE.MathUtils.lerp(s.srcY, forgeCenter.y + 0.34 * (1 - ease), ease);
          pz = THREE.MathUtils.lerp(s.srcZ, forgeCenter.z, ease);
        } else if (profile.particleShape === 'column') {
          // Vertical emerald growth column
          px = THREE.MathUtils.lerp(s.srcX, forgeCenter.x + Math.cos(angle) * 0.12, ease);
          py = THREE.MathUtils.lerp(s.srcY, forgeCenter.y + ease * 0.52, ease);
          pz = THREE.MathUtils.lerp(s.srcZ, forgeCenter.z + Math.sin(angle) * 0.12, ease);
        } else {
          const rad = (1 - ease) * s.orbitRadius * 2.1;
          px = THREE.MathUtils.lerp(s.srcX, forgeCenter.x + Math.cos(angle) * rad, ease);
          py =
            THREE.MathUtils.lerp(s.srcY, forgeCenter.y + 0.22, ease) +
            Math.sin(ease * Math.PI) * (profile.particleShape === 'bounce' ? 0.32 : 0.18);
          pz = THREE.MathUtils.lerp(s.srcZ, forgeCenter.z + Math.sin(angle) * rad, ease);
        }
        scale *= 0.85 + Math.sin(t * Math.PI) * 0.35;
      } else if (mode === 'materialize') {
        const ease = 1 - Math.pow(1 - t, 3);
        const angle = s.phaseOffset + elapsedSec * 3.5;
        const spread = (1 - ease) * 0.28;
        px = THREE.MathUtils.lerp(forgeCenter.x + Math.cos(angle) * spread, outputCenter.x, ease);
        py = THREE.MathUtils.lerp(forgeCenter.y + 0.22, outputCenter.y, ease) + Math.sin(ease * Math.PI) * 0.12;
        pz = THREE.MathUtils.lerp(forgeCenter.z + Math.sin(angle) * spread, outputCenter.z, ease);
        scale *= Math.max(0.001, (1 - ease) * 1.15);
      }

      this.dummy.position.set(px, py, pz);
      this.dummy.rotation.set(
        elapsedSec * 1.4 + s.phaseOffset,
        elapsedSec * 1.8 - s.phaseOffset,
        0,
      );
      this.dummy.scale.setScalar(Math.max(0.001, scale));
      this.dummy.updateMatrix();
      this.mesh.setMatrixAt(i, this.dummy.matrix);
    }

    this.mesh.instanceMatrix.needsUpdate = true;
  }

  public dispose(): void {
    this.geometry.dispose();
    this.material.dispose();
  }
}

export const BASE_CRAFTING_SLOT_SPREAD = 1.12;
export const BASE_CRAFTING_SLOT_Y = 0.72;
export const BASE_CRAFTING_SLOT_SCALE = 1;

export interface SlotTransformSnapshot {
  lx: number;
  ly: number;
  lz: number;
  scale: number;
}

/**
 * Pure deterministic slot transform solver computed from immutable baseline constants
 * so ingredients ALWAYS return to exact scale = 1.0 and exact matrix coordinates after crafting.
 */
export function computeCraftingSlotTransform(params: {
  phase: RecipeExperiencePhase;
  targetCoord: { x: number; z: number };
  fromCoord: { x: number; z: number };
  itemKind: 'retained' | 'migrated' | 'entering';
  isSwitching: boolean;
  switchProgress: number;
  craftProgress: number;
  postCraftRestoreProgress: number;
}): SlotTransformSnapshot {
  const {
    phase,
    targetCoord,
    fromCoord,
    itemKind,
    isSwitching,
    switchProgress,
    craftProgress,
    postCraftRestoreProgress,
  } = params;

  let lx = targetCoord.x * BASE_CRAFTING_SLOT_SPREAD;
  let lz = targetCoord.z * BASE_CRAFTING_SLOT_SPREAD;
  let ly = BASE_CRAFTING_SLOT_Y;
  let scale = BASE_CRAFTING_SLOT_SCALE;

  if (isSwitching) {
    const sw = Math.max(0, Math.min(1, switchProgress));
    const ease = 1 - Math.pow(1 - sw, 3);
    if (itemKind === 'migrated') {
      lx = fromCoord.x * BASE_CRAFTING_SLOT_SPREAD + (lx - fromCoord.x * BASE_CRAFTING_SLOT_SPREAD) * ease;
      lz = fromCoord.z * BASE_CRAFTING_SLOT_SPREAD + (lz - fromCoord.z * BASE_CRAFTING_SLOT_SPREAD) * ease;
      ly += Math.sin(ease * Math.PI) * 0.24;
    } else if (itemKind === 'entering') {
      scale *= Math.max(0.001, ease);
      ly += (1 - ease) * 0.28;
    }
  }

  if (phase === 'CRAFTING_LIFT') {
    const p = Math.max(0, Math.min(1, craftProgress / 0.28));
    const liftEase = 1 - Math.pow(1 - p, 2);
    ly += liftEase * 0.26;
    scale *= 1 + liftEase * 0.08;
  } else if (phase === 'CRAFTING_CONVERGE') {
    const p = Math.max(0, Math.min(1, (craftProgress - 0.28) / 0.42));
    const convEase = p * p * (3 - 2 * p);
    lx = lx + (0 - lx) * convEase;
    lz = lz + (0 - lz) * convEase;
    ly = ly + 0.26 + (0.94 - (ly + 0.26)) * convEase;
    const smoothExit = Math.max(0, Math.min(1, (p - 0.52) / (0.96 - 0.52)));
    const smoothExitHermite = smoothExit * smoothExit * (3 - 2 * smoothExit);
    scale *= Math.max(0.001, 1 - smoothExitHermite);
  } else if (phase === 'CRAFTING_MATERIALIZE') {
    scale *= 0.001;
  } else if (phase === 'CRAFTED') {
    // Smoothly re-materialize grid ingredients back to EXACT baseline scale = 1.0 and base Y = 0.72
    const rp = Math.max(0, Math.min(1, postCraftRestoreProgress));
    const restoreEase = 1 - Math.pow(1 - rp, 3);
    scale *= 0.001 + (BASE_CRAFTING_SLOT_SCALE - 0.001) * restoreEase;
    ly = BASE_CRAFTING_SLOT_Y + (1 - restoreEase) * 0.08;
  }

  return { lx, ly, lz, scale };
}

export class RecipeDirector {
  public phase: RecipeExperiencePhase = 'ARRIVAL';
  public reducedMotion: boolean;
  public arrivalElapsed = 0;
  public readonly arrivalDuration = 1.65;

  public phaseElapsed = 0;
  public craftProgress = 0;
  public postCraftRestoreElapsed = 0;
  public readonly postCraftRestoreDuration = 0.24;
  public isInspecting = false;
  public inspectBlend = 0;
  public hoveredSlot: number | null = null;
  public selectedSlot: number | null = null;
  public switchElapsed = 0;
  public isSwitching = false;
  public readonly switchDuration = 0.54;

  constructor(reducedMotion = false) {
    this.reducedMotion = reducedMotion;
    if (reducedMotion) {
      this.phase = 'READY';
      this.arrivalElapsed = this.arrivalDuration;
    }
  }

  public skipArrival(): void {
    this.arrivalElapsed = this.arrivalDuration;
    if (this.phase === 'ARRIVAL') {
      this.phase = 'READY';
    }
  }

  public triggerRecipeSwitch(): void {
    this.hoveredSlot = null;
    this.selectedSlot = null;
    this.isSwitching = !this.reducedMotion;
    this.switchElapsed = 0;
    this.postCraftRestoreElapsed = this.postCraftRestoreDuration;
    if (this.phase !== 'ARRIVAL' && !this.isInspecting) {
      this.phase = 'READY';
      this.phaseElapsed = 0;
      this.craftProgress = 0;
    }
  }

  public triggerCraftPreview(profile: RecipeAnimationProfile): void {
    if (this.isInspecting) {
      this.isInspecting = false;
    }
    this.postCraftRestoreElapsed = 0;
    if (this.reducedMotion) {
      this.phase = 'CRAFTED';
      this.phaseElapsed = 0;
      this.craftProgress = 1;
      this.postCraftRestoreElapsed = this.postCraftRestoreDuration;
      return;
    }
    this.phase = 'CRAFTING_LIFT';
    this.phaseElapsed = 0;
    this.craftProgress = 0;
    void profile;
  }

  public resetRecipe(): void {
    this.isInspecting = false;
    this.selectedSlot = null;
    this.phase = 'READY';
    this.phaseElapsed = 0;
    this.craftProgress = 0;
    this.postCraftRestoreElapsed = this.postCraftRestoreDuration;
  }

  public toggleInspect(force?: boolean): boolean {
    const next = typeof force === 'boolean' ? force : !this.isInspecting;
    this.isInspecting = next;
    this.selectedSlot = null;
    if (next) {
      this.phase = 'INSPECT';
    } else {
      this.phase = this.craftProgress >= 0.99 ? 'CRAFTED' : 'READY';
      if (this.phase === 'CRAFTED') {
        this.postCraftRestoreElapsed = this.postCraftRestoreDuration;
      }
    }
    return next;
  }

  public step(
    deltaSec: number,
    profile: RecipeAnimationProfile,
    onPhaseChange?: (phase: RecipeExperiencePhase) => void,
    onCraftCompleted?: () => void,
  ): void {
    const dt = Math.min(0.06, Math.max(0.001, deltaSec));

    if (this.isSwitching) {
      this.switchElapsed += dt;
      if (this.switchElapsed >= this.switchDuration) {
        this.isSwitching = false;
        this.switchElapsed = this.switchDuration;
      }
    }

    const inspectTarget = this.isInspecting ? 1 : 0;
    if (this.reducedMotion) {
      this.inspectBlend = inspectTarget;
    } else {
      const alpha = 1 - Math.exp(-7.5 * dt);
      this.inspectBlend += (inspectTarget - this.inspectBlend) * alpha;
    }

    if (this.phase === 'ARRIVAL') {
      this.arrivalElapsed += dt;
      if (this.arrivalElapsed >= this.arrivalDuration) {
        this.arrivalElapsed = this.arrivalDuration;
        this.phase = 'READY';
        this.phaseElapsed = 0;
        onPhaseChange?.('READY');
      }
      return;
    }

    if (this.phase === 'CRAFTING_LIFT') {
      this.phaseElapsed += dt;
      const ratio = Math.min(1, this.phaseElapsed / profile.liftDurationSec);
      this.craftProgress = ratio * 0.28;
      if (ratio >= 1) {
        this.phase = 'CRAFTING_CONVERGE';
        this.phaseElapsed = 0;
        onPhaseChange?.('CRAFTING_CONVERGE');
      }
    } else if (this.phase === 'CRAFTING_CONVERGE') {
      this.phaseElapsed += dt;
      const ratio = Math.min(1, this.phaseElapsed / profile.convergeDurationSec);
      this.craftProgress = 0.28 + ratio * 0.42;
      if (ratio >= 1) {
        this.phase = 'CRAFTING_MATERIALIZE';
        this.phaseElapsed = 0;
        onPhaseChange?.('CRAFTING_MATERIALIZE');
      }
    } else if (this.phase === 'CRAFTING_MATERIALIZE') {
      this.phaseElapsed += dt;
      const ratio = Math.min(1, this.phaseElapsed / profile.materialDurationSec);
      this.craftProgress = 0.7 + ratio * 0.3;
      if (ratio >= 1) {
        this.craftProgress = 1;
        this.phase = 'CRAFTED';
        this.phaseElapsed = 0;
        this.postCraftRestoreElapsed = this.reducedMotion
          ? this.postCraftRestoreDuration
          : 0;
        onPhaseChange?.('CRAFTED');
        onCraftCompleted?.();
      }
    } else if (this.phase === 'CRAFTED') {
      if (this.postCraftRestoreElapsed < this.postCraftRestoreDuration) {
        this.postCraftRestoreElapsed = Math.min(
          this.postCraftRestoreDuration,
          this.postCraftRestoreElapsed + dt,
        );
      }
    }
  }

  public getArrivalProgress(): number {
    return Math.max(0, Math.min(1, this.arrivalElapsed / this.arrivalDuration));
  }

  public getSwitchProgress(): number {
    if (!this.isSwitching) return 1;
    return Math.max(0, Math.min(1, this.switchElapsed / this.switchDuration));
  }

  public getPostCraftRestoreProgress(): number {
    if (this.reducedMotion || this.postCraftRestoreDuration <= 0) return 1;
    return Math.max(
      0,
      Math.min(1, this.postCraftRestoreElapsed / this.postCraftRestoreDuration),
    );
  }
}
