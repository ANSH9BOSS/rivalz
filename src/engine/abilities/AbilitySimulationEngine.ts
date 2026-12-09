/**
 * Reusable 20 TPS Deterministic Ability Simulation Engine
 * Designed for Ranked SMP (Hierarchy Hammer, Diamond Spear, Rank Stealing) and
 * future Corrupted SMP / Weapons SMP interactive ability demonstrations.
 *
 * Separates fixed 20 TPS gameplay simulation (50ms/tick) from 60fps render interpolation
 * and camera choreography.
 */

export const TICK_RATE_TPS = 20;
export const TICK_DURATION_SEC = 1 / TICK_RATE_TPS; // 0.05s = 50ms

export type SimulationTimeScale = 0.25 | 0.5 | 1.0;

/** Deterministic seeded PRNG (Mulberry32) for reproducible ability replays */
export function createSeededRng(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export type AbilityParticleKind =
  | 'DUST'
  | 'ELECTRIC_SPARK'
  | 'EXPLOSION_EMITTER'
  | 'GUST_EMITTER_LARGE'
  | 'ASH'
  | 'WHITE_ASH'
  | 'SMOKE'
  | 'BLOCK_TRAIL'
  | 'LUNGE_TRAIL';

export interface SimParticle {
  id: number;
  kind: AbilityParticleKind;
  x: number;
  y: number;
  z: number;
  prevX: number;
  prevY: number;
  prevZ: number;
  vx: number;
  vy: number;
  vz: number;
  r: number;
  g: number;
  b: number;
  size: number;
  ageTicks: number;
  maxAgeTicks: number;
  gravity: number;
  drag: number;
}

export type DebrisVariant = 'cobblestone' | 'stone' | 'dirt';

export interface SimDebrisBlock {
  id: number;
  variant: DebrisVariant;
  x: number;
  y: number;
  z: number;
  prevX: number;
  prevY: number;
  prevZ: number;
  vx: number;
  vy: number;
  vz: number;
  rotX: number;
  rotY: number;
  rotZ: number;
  scale: number;
  ageTicks: number;
  maxAgeTicks: number;
}

export interface SimGroundRing {
  id: number;
  x: number;
  y: number;
  z: number;
  radius: number;
  points: number;
  rotationRad: number;
  rotationSpeedRadPerTick: number;
  ageTicks: number;
  maxAgeTicks: number;
  r: number;
  g: number;
  b: number;
}

export interface SimEntityPose {
  x: number;
  y: number;
  z: number;
  prevX: number;
  prevY: number;
  prevZ: number;
  vx: number;
  vy: number;
  vz: number;
  yaw: number;
  pitch: number;
  swingTicks: number;
  hurtFlashTicks: number;
  levitationTicks: number;
  fallProtectionTicks: number;
  healthHp: number;
  maxHealthHp: number;
}

export type AbilityAudioEventName =
  | 'ENTITY_BREEZE_DEFLECT'
  | 'BLOCK_ANVIL_LAND'
  | 'ITEM_TRIDENT_THUNDER'
  | 'ENTITY_GENERIC_EXPLODE'
  | 'NOTE_BLOCK_HAT'
  | 'PLAYER_LEVELUP'
  | 'TOAST_CHALLENGE_COMPLETE'
  | 'MACE_SMASH'
  | 'SPEAR_LUNGE';

export interface AbilityAudioCue {
  sound: AbilityAudioEventName;
  volume: number;
  pitch: number;
  tick: number;
}

export interface AbilityTimelineHandle {
  id: string;
  label: string;
  startTick: number;
  durationTicks: number;
  currentTick: number;
  isPreviewOnly: boolean;
  finished: boolean;
}

export interface SimulationSnapshot {
  tick: number;
  timeScale: SimulationTimeScale;
  paused: boolean;
  attacker: SimEntityPose;
  target: SimEntityPose;
  comboHits: number;
  comboResetTicksRemaining: number;
  sentencingCooldownTicks: number;
  sentencingActiveTicks: number;
  verdictCooldownTicks: number;
  activeTimeline: AbilityTimelineHandle | null;
  lastDamageAppliedHp: number | null;
  lastQualifyingReason: string | null;
  particleCount: number;
  debrisCount: number;
}

export type TickListener = (
  tick: number,
  engine: AbilitySimulationEngine,
) => void;

export type AudioListener = (cue: AbilityAudioCue) => void;

/**
 * Self-contained fixed-tick simulation runner with seeded randomness,
 * bounded entity/particle/debris pools, and zero-allocation update helpers.
 */
export class AbilitySimulationEngine {
  public tick = 0;
  public timeScale: SimulationTimeScale = 1.0;
  public paused = false;
  private accumulatorSec = 0;
  private rng: () => number;
  private nextId = 1;

  public attacker: SimEntityPose;
  public target: SimEntityPose;
  public particles: SimParticle[] = [];
  public debris: SimDebrisBlock[] = [];
  public rings: SimGroundRing[] = [];

  public comboHits = 0;
  public comboResetTicksRemaining = 0;
  public sentencingCooldownTicks = 0;
  public sentencingActiveTicks = 0;
  public verdictCooldownTicks = 0;
  public lastDamageAppliedHp: number | null = null;
  public lastQualifyingReason: string | null = null;
  public activeTimeline: AbilityTimelineHandle | null = null;

  private tickListeners = new Set<TickListener>();
  private audioListeners = new Set<AudioListener>();

  constructor(seed = 1337) {
    this.rng = createSeededRng(seed);
    this.attacker = this.createDefaultAttacker();
    this.target = this.createDefaultTarget(40);
  }

  private createDefaultAttacker(): SimEntityPose {
    return {
      x: -2.4,
      y: 0,
      z: 0,
      prevX: -2.4,
      prevY: 0,
      prevZ: 0,
      vx: 0,
      vy: 0,
      vz: 0,
      yaw: Math.PI * 0.5,
      pitch: 0,
      swingTicks: 0,
      hurtFlashTicks: 0,
      levitationTicks: 0,
      fallProtectionTicks: 0,
      healthHp: 40,
      maxHealthHp: 40,
    };
  }

  private createDefaultTarget(maxHp = 40): SimEntityPose {
    return {
      x: 2.0,
      y: 0,
      z: 0,
      prevX: 2.0,
      prevY: 0,
      prevZ: 0,
      vx: 0,
      vy: 0,
      vz: 0,
      yaw: -Math.PI * 0.5,
      pitch: 0,
      swingTicks: 0,
      hurtFlashTicks: 0,
      levitationTicks: 0,
      fallProtectionTicks: 0,
      healthHp: maxHp,
      maxHealthHp: maxHp,
    };
  }

  public reseed(seed: number): void {
    this.rng = createSeededRng(seed);
  }

  public rand(): number {
    return this.rng();
  }

  public randRange(min: number, max: number): number {
    return min + this.rng() * (max - min);
  }

  public onTick(listener: TickListener): () => void {
    this.tickListeners.add(listener);
    return () => this.tickListeners.delete(listener);
  }

  public onAudio(listener: AudioListener): () => void {
    this.audioListeners.add(listener);
    return () => this.audioListeners.delete(listener);
  }

  public emitAudio(sound: AbilityAudioEventName, volume = 1.0, pitch = 1.0): void {
    const cue: AbilityAudioCue = {
      sound,
      volume,
      pitch,
      tick: this.tick,
    };
    this.audioListeners.forEach((cb) => cb(cue));
  }

  public spawnParticle(
    p: Omit<SimParticle, 'id' | 'prevX' | 'prevY' | 'prevZ' | 'ageTicks'>,
  ): void {
    if (this.particles.length >= 600) {
      this.particles.shift();
    }
    this.particles.push({
      ...p,
      id: this.nextId++,
      prevX: p.x,
      prevY: p.y,
      prevZ: p.z,
      ageTicks: 0,
    });
  }

  public spawnDebris(
    d: Omit<SimDebrisBlock, 'id' | 'prevX' | 'prevY' | 'prevZ' | 'ageTicks'>,
  ): void {
    this.debris.push({
      ...d,
      id: this.nextId++,
      prevX: d.x,
      prevY: d.y,
      prevZ: d.z,
      ageTicks: 0,
    });
  }

  public spawnGroundRing(
    r: Omit<SimGroundRing, 'id' | 'ageTicks'>,
  ): void {
    this.rings.push({
      ...r,
      id: this.nextId++,
      ageTicks: 0,
    });
  }

  public clearDebris(): void {
    this.debris = [];
  }

  public clearVfx(): void {
    this.particles = [];
    this.debris = [];
    this.rings = [];
  }

  public resetAll(targetMaxHp = 40, seed = 1337): void {
    this.tick = 0;
    this.accumulatorSec = 0;
    this.reseed(seed);
    this.attacker = this.createDefaultAttacker();
    this.target = this.createDefaultTarget(targetMaxHp);
    this.comboHits = 0;
    this.comboResetTicksRemaining = 0;
    this.sentencingCooldownTicks = 0;
    this.sentencingActiveTicks = 0;
    this.verdictCooldownTicks = 0;
    this.lastDamageAppliedHp = null;
    this.lastQualifyingReason = null;
    this.activeTimeline = null;
    this.clearVfx();
  }

  /**
   * Advances simulation with fixed 20 TPS steps and returns render interpolation alpha [0..1).
   */
  public advanceFrame(deltaSec: number): number {
    if (this.paused) {
      return this.accumulatorSec / TICK_DURATION_SEC;
    }
    const clampedDelta = Math.min(0.2, Math.max(0, deltaSec)) * this.timeScale;
    this.accumulatorSec += clampedDelta;

    let substeps = 0;
    while (this.accumulatorSec >= TICK_DURATION_SEC && substeps < 8) {
      this.stepSingleTick();
      this.accumulatorSec -= TICK_DURATION_SEC;
      substeps += 1;
    }
    if (substeps >= 8) {
      this.accumulatorSec = 0;
    }
    return this.accumulatorSec / TICK_DURATION_SEC;
  }

  /** Deterministic single-tick step (50ms Minecraft server tick) */
  public stepSingleTick(): void {
    this.tick += 1;

    // 1. Cooldowns & timers
    if (this.sentencingCooldownTicks > 0) this.sentencingCooldownTicks -= 1;
    if (this.sentencingActiveTicks > 0) this.sentencingActiveTicks -= 1;
    if (this.verdictCooldownTicks > 0) this.verdictCooldownTicks -= 1;
    if (this.comboResetTicksRemaining > 0) {
      this.comboResetTicksRemaining -= 1;
      if (this.comboResetTicksRemaining === 0) {
        this.comboHits = 0;
      }
    }

    // 2. Active timeline tracking
    if (this.activeTimeline && !this.activeTimeline.finished) {
      this.activeTimeline.currentTick += 1;
      if (this.activeTimeline.currentTick >= this.activeTimeline.durationTicks) {
        this.activeTimeline.finished = true;
      }
    }

    // 3. Entity kinematics (attacker & target)
    this.stepEntityPose(this.attacker, false);
    this.stepEntityPose(this.target, true);

    // 4. Listeners run ability-specific per-tick choreography
    this.tickListeners.forEach((cb) => cb(this.tick, this));

    // 5. Particle physics
    const survivingParticles: SimParticle[] = [];
    for (let i = 0; i < this.particles.length; i++) {
      const p = this.particles[i];
      p.ageTicks += 1;
      if (p.ageTicks > p.maxAgeTicks) continue;
      p.prevX = p.x;
      p.prevY = p.y;
      p.prevZ = p.z;
      p.vy -= p.gravity;
      p.vx *= p.drag;
      p.vy *= p.drag;
      p.vz *= p.drag;
      p.x += p.vx;
      p.y = Math.max(0.02, p.y + p.vy);
      p.z += p.vz;
      survivingParticles.push(p);
    }
    this.particles = survivingParticles;

    // 6. Ground rings rotation
    const survivingRings: SimGroundRing[] = [];
    for (let i = 0; i < this.rings.length; i++) {
      const r = this.rings[i];
      r.ageTicks += 1;
      if (r.ageTicks > r.maxAgeTicks) continue;
      r.rotationRad += r.rotationSpeedRadPerTick;
      survivingRings.push(r);
    }
    this.rings = survivingRings;

    // 7. Terrain debris blocks (gravity -0.045/tick, rotation (0.25t, 0.2t, 0.15t), trails every 3 ticks, shrink > 55%)
    const survivingDebris: SimDebrisBlock[] = [];
    for (let i = 0; i < this.debris.length; i++) {
      const d = this.debris[i];
      d.ageTicks += 1;
      if (d.ageTicks > d.maxAgeTicks) continue;
      d.prevX = d.x;
      d.prevY = d.y;
      d.prevZ = d.z;
      d.vy -= 0.045;
      d.x += d.vx;
      d.y += d.vy;
      d.z += d.vz;
      if (d.y < 0.14) {
        d.y = 0.14;
        d.vy = Math.abs(d.vy) * 0.28;
        d.vx *= 0.72;
        d.vz *= 0.72;
      }
      const t = d.ageTicks;
      d.rotX = 0.25 * t;
      d.rotY = 0.2 * t;
      d.rotZ = 0.15 * t;

      const lifeRatio = d.ageTicks / Math.max(1, d.maxAgeTicks);
      if (lifeRatio > 0.55) {
        const shrinkPhase = (lifeRatio - 0.55) / 0.45;
        d.scale = Math.max(0.001, 1 - shrinkPhase);
      }

      if (d.ageTicks % 3 === 0) {
        const trailColor =
          d.variant === 'cobblestone'
            ? [0.48, 0.48, 0.5]
            : d.variant === 'stone'
              ? [0.56, 0.56, 0.58]
              : [0.45, 0.32, 0.22];
        this.spawnParticle({
          kind: 'BLOCK_TRAIL',
          x: d.x,
          y: d.y,
          z: d.z,
          vx: (this.rng() - 0.5) * 0.04,
          vy: 0.02,
          vz: (this.rng() - 0.5) * 0.04,
          r: trailColor[0],
          g: trailColor[1],
          b: trailColor[2],
          size: 0.9,
          maxAgeTicks: 10,
          gravity: 0.02,
          drag: 0.9,
        });
      }

      survivingDebris.push(d);
    }
    this.debris = survivingDebris;
  }

  private stepEntityPose(e: SimEntityPose, isTarget: boolean): void {
    e.prevX = e.x;
    e.prevY = e.y;
    e.prevZ = e.z;
    if (e.swingTicks > 0) e.swingTicks -= 1;
    if (e.hurtFlashTicks > 0) e.hurtFlashTicks -= 1;
    if (e.fallProtectionTicks > 0) e.fallProtectionTicks -= 1;

    if (e.levitationTicks > 0) {
      e.levitationTicks -= 1;
      // Levitation I lifts ~0.9 blocks/sec (~0.045 blocks/tick)
      e.vy = 0.045;
    } else if (e.y > 0 || e.vy > 0) {
      e.vy -= 0.08;
    }

    e.x += e.vx;
    e.y += e.vy;
    e.z += e.vz;

    // Arena horizontal boundary clamp [-4.5, 4.5]
    e.x = Math.max(-4.5, Math.min(4.5, e.x));
    e.z = Math.max(-3.2, Math.min(3.2, e.z));

    if (e.y <= 0) {
      e.y = 0;
      e.vy = 0;
      e.vx *= isTarget ? 0.65 : 0.72;
      e.vz *= isTarget ? 0.65 : 0.72;
    } else {
      e.vx *= 0.91;
      e.vz *= 0.91;
    }
  }

  public getSnapshot(): SimulationSnapshot {
    return {
      tick: this.tick,
      timeScale: this.timeScale,
      paused: this.paused,
      attacker: { ...this.attacker },
      target: { ...this.target },
      comboHits: this.comboHits,
      comboResetTicksRemaining: this.comboResetTicksRemaining,
      sentencingCooldownTicks: this.sentencingCooldownTicks,
      sentencingActiveTicks: this.sentencingActiveTicks,
      verdictCooldownTicks: this.verdictCooldownTicks,
      activeTimeline: this.activeTimeline ? { ...this.activeTimeline } : null,
      lastDamageAppliedHp: this.lastDamageAppliedHp,
      lastQualifyingReason: this.lastQualifyingReason,
      particleCount: this.particles.length,
      debrisCount: this.debris.length,
    };
  }
}
