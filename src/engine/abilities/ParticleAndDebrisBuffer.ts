import * as THREE from 'three';
import {
  calculateVerdictResistanceDamage,
  EXECUTION_SKULL_VERTICES_20,
  HIERARCHY_HAMMER_SPEC,
} from '../../data/rankedSmpRegistry';
import type { AbilitySimulationEngine } from './AbilitySimulationEngine';

export interface SentencingOptions {
  speedSetting: number; // default 1.0, clamped 0.1..2.5
  triggerMissCooldown?: boolean;
  eyeDirection?: [number, number, number];
}

export interface VerdictOptions {
  resistanceAmplifier: number | null; // null = none, 0..3 = Res I..IV
  isPreviewOnly?: boolean;
}

/**
 * Reusable Hierarchy Hammer Ability Choreography Controller
 * Attaches to AbilitySimulationEngine to run exact tick-timed mechanics:
 * - Ability 01: Sentencing (15t particles + 4x 16-pt rotating golden rings + 100t fall protection)
 * - Ability 02: Verdict (4th qualifying hit, 60t Levitation I -> Tick 60 Fibonacci 48 sparks + 80-pt helix + 36-pt ring + 24 debris blocks -> Tick 115 full cleanup)
 * - Ability 03: Mace Smash (>= 1.5 blocks fall distance qualification)
 * - Ability 04: Execution Skull (100t, 20 skull vertices, ASH / WHITE_ASH / SMOKE)
 */
export class HierarchyHammerAbilityController {
  private readonly engine: AbilitySimulationEngine;
  private sentencingStartTick: number | null = null;
  private sentencingRingsSpawned = 0;

  private verdictStartTick: number | null = null;
  private verdictResistanceAmp: number | null = null;
  private verdictImpactDone = false;

  private skullStartTick: number | null = null;
  private unsubscribe: () => void;

  constructor(engine: AbilitySimulationEngine) {
    this.engine = engine;
    this.unsubscribe = engine.onTick((tick) => this.handleTick(tick));
  }

  public dispose(): void {
    this.unsubscribe();
  }

  public activateSentencing(opts: SentencingOptions): {
    accepted: boolean;
    reason: string;
    clampedSpeed: number;
  } {
    const spec = HIERARCHY_HAMMER_SPEC.sentencing;
    if (this.engine.sentencingCooldownTicks > 0) {
      return {
        accepted: false,
        reason: `Miss cooldown active (${(this.engine.sentencingCooldownTicks / 20).toFixed(1)}s remaining)`,
        clampedSpeed: spec.defaultDashSpeed,
      };
    }

    const clampedSpeed = THREE.MathUtils.clamp(
      opts.speedSetting,
      spec.speedClampMin,
      spec.speedClampMax,
    );

    const dir = new THREE.Vector3(
      opts.eyeDirection?.[0] ?? 1,
      opts.eyeDirection?.[1] ?? 0.12,
      opts.eyeDirection?.[2] ?? 0,
    ).normalize();

    // Scale velocity: eyeDirection * (2.2 * clampedSpeed), override vertical to 0.75 (normalized to ~0.38 simulation blocks/tick)
    const horizFactor = 0.24 * spec.velocityScale * clampedSpeed;
    this.engine.attacker.vx = dir.x * horizFactor;
    this.engine.attacker.vz = dir.z * horizFactor;
    this.engine.attacker.vy = 0.36; // visual equivalent of 0.75 upward impulse under 0.08/tick gravity
    this.engine.attacker.fallProtectionTicks = spec.fallProtectionTicks; // 100 ticks = 5s
    this.engine.sentencingActiveTicks = spec.fallProtectionTicks;

    if (opts.triggerMissCooldown) {
      this.engine.sentencingCooldownTicks = spec.missCooldownSeconds * 20;
    }

    // Tick 0: Play ENTITY_BREEZE_DEFLECT (vol 0.75, pitch 0.7) & spawn initial golden ground ring
    this.engine.emitAudio('ENTITY_BREEZE_DEFLECT', spec.soundVolume, spec.soundPitch);
    this.sentencingStartTick = this.engine.tick;
    this.sentencingRingsSpawned = 1;
    this.spawnSentencingRing(0);

    this.engine.activeTimeline = {
      id: 'sentencing',
      label: 'Sentencing Dash',
      startTick: this.engine.tick,
      durationTicks: spec.fallProtectionTicks,
      currentTick: 0,
      isPreviewOnly: false,
      finished: false,
    };

    return {
      accepted: true,
      reason: `Sentencing activated (speed ${clampedSpeed.toFixed(2)}x, 5.0s fall protection).`,
      clampedSpeed,
    };
  }

  private spawnSentencingRing(index: number): void {
    const spec = HIERARCHY_HAMMER_SPEC.sentencing;
    this.engine.spawnGroundRing({
      x: this.engine.attacker.x,
      y: 0.05 + index * 0.015,
      z: this.engine.attacker.z,
      radius: spec.ringRadiusBlocks,
      points: spec.pointsPerRing,
      rotationRad: index * (Math.PI / 8),
      rotationSpeedRadPerTick: spec.ringRotationIncrementRad,
      maxAgeTicks: 22,
      r: spec.dustRgb[0] / 255,
      g: spec.dustRgb[1] / 255,
      b: spec.dustRgb[2] / 255,
    });
  }

  public performQualifyingAttack(
    kind: 'mace_smash' | 'airborne_hit' | 'sentencing_hit',
    fallDistanceBlocks: number,
    verdictOptions: VerdictOptions,
  ): {
    qualified: boolean;
    verdictTriggered: boolean;
    comboHits: number;
    message: string;
  } {
    const smashMin = HIERARCHY_HAMMER_SPEC.maceSmash.defaultMinFallDistanceBlocks;
    let qualified = false;
    let reason = '';

    if (kind === 'mace_smash') {
      if (fallDistanceBlocks >= smashMin) {
        qualified = true;
        reason = `Mace Smash (${fallDistanceBlocks.toFixed(1)} >= ${smashMin} blocks)`;
        this.engine.attacker.y = Math.min(2.4, fallDistanceBlocks * 0.45);
        this.engine.attacker.vy = -0.35;
        this.engine.emitAudio('MACE_SMASH', 0.9, 0.95);
      } else {
        reason = `Fall distance ${fallDistanceBlocks.toFixed(1)}m < ${smashMin}m minimum (does not qualify)`;
      }
    } else if (kind === 'airborne_hit') {
      qualified = true;
      reason = 'Airborne hit';
      this.engine.attacker.y = 0.85;
      this.engine.attacker.vy = 0.15;
      this.engine.emitAudio('MACE_SMASH', 0.7, 1.15);
    } else if (kind === 'sentencing_hit') {
      if (this.engine.sentencingActiveTicks > 0) {
        qualified = true;
        reason = 'Hit while Sentencing active';
        this.engine.emitAudio('MACE_SMASH', 0.78, 1.05);
      } else {
        reason = 'Sentencing is not active (activate Sentencing first)';
      }
    }

    this.engine.attacker.swingTicks = 8;
    this.engine.lastQualifyingReason = reason;

    if (!qualified) {
      return {
        qualified: false,
        verdictTriggered: false,
        comboHits: this.engine.comboHits,
        message: reason,
      };
    }

    if (this.engine.verdictCooldownTicks > 0) {
      return {
        qualified: true,
        verdictTriggered: false,
        comboHits: this.engine.comboHits,
        message: `${reason} — Verdict on cooldown (${(this.engine.verdictCooldownTicks / 20).toFixed(1)}s remaining)`,
      };
    }

    this.engine.target.hurtFlashTicks = 8;
    this.engine.comboHits += 1;
    this.engine.comboResetTicksRemaining =
      HIERARCHY_HAMMER_SPEC.verdict.comboResetTicks;

    // Trigger condition: comboHits > comboRequired (3 -> triggers on 4th qualifying hit)
    if (this.engine.comboHits > HIERARCHY_HAMMER_SPEC.verdict.defaultComboRequired) {
      this.engine.comboHits = 0;
      this.engine.comboResetTicksRemaining = 0;
      this.triggerVerdict(verdictOptions, false);
      return {
        qualified: true,
        verdictTriggered: true,
        comboHits: 4,
        message: `4th qualifying hit (${reason}) — VERDICT TRIGGERED!`,
      };
    }

    return {
      qualified: true,
      verdictTriggered: false,
      comboHits: this.engine.comboHits,
      message: `${reason} — Combo ${this.engine.comboHits}/4 toward Verdict.`,
    };
  }

  public triggerVerdict(
    opts: VerdictOptions,
    isPreviewOnly: boolean,
  ): { started: boolean; reason: string } {
    const spec = HIERARCHY_HAMMER_SPEC.verdict;
    if (!isPreviewOnly && this.engine.verdictCooldownTicks > 0) {
      return {
        started: false,
        reason: `Verdict cooldown active (${(this.engine.verdictCooldownTicks / 20).toFixed(1)}s).`,
      };
    }

    if (!isPreviewOnly) {
      this.engine.verdictCooldownTicks = spec.cooldownTicks; // 30s = 600 ticks
    }

    this.verdictStartTick = this.engine.tick;
    this.verdictResistanceAmp = opts.resistanceAmplifier;
    this.verdictImpactDone = false;

    // Tick 0: Apply Levitation I for 60 ticks, play BLOCK_ANVIL_LAND & ITEM_TRIDENT_THUNDER
    this.engine.target.levitationTicks = spec.levitationTicks;
    this.engine.emitAudio('BLOCK_ANVIL_LAND', 0.9, 0.85);
    this.engine.emitAudio('ITEM_TRIDENT_THUNDER', 0.85, 1.0);

    this.engine.activeTimeline = {
      id: 'verdict',
      label: isPreviewOnly ? 'Verdict (Animation Preview)' : 'Verdict Finisher',
      startTick: this.engine.tick,
      durationTicks: spec.totalTicks, // 115 ticks = 5.75s
      currentTick: 0,
      isPreviewOnly,
      finished: false,
    };

    return {
      started: true,
      reason: isPreviewOnly
        ? 'Animation preview started (115 ticks / 5.75s).'
        : 'Verdict initiated — 60 ticks Levitation I before impact.',
    };
  }

  public triggerExecutionSkull(): void {
    const spec = HIERARCHY_HAMMER_SPEC.executionSkull;
    this.skullStartTick = this.engine.tick;
    this.engine.activeTimeline = {
      id: 'execution_skull',
      label: 'Execution Skull (5s)',
      startTick: this.engine.tick,
      durationTicks: spec.durationTicks, // 100 ticks
      currentTick: 0,
      isPreviewOnly: false,
      finished: false,
    };
  }

  private handleTick(tick: number): void {
    // 1. Sentencing ticks 1..15
    if (this.sentencingStartTick !== null) {
      const elapsed = tick - this.sentencingStartTick;
      const spec = HIERARCHY_HAMMER_SPEC.sentencing;

      if (elapsed >= spec.dustStartTick && elapsed <= spec.dustEndTick) {
        for (let i = 0; i < spec.dustParticlesPerTick; i++) {
          this.engine.spawnParticle({
            kind: 'DUST',
            x: this.engine.attacker.x + (this.engine.rand() - 0.5) * 0.45,
            y: this.engine.attacker.y + 0.35 + this.engine.rand() * 0.8,
            z: this.engine.attacker.z + (this.engine.rand() - 0.5) * 0.45,
            vx: (this.engine.rand() - 0.5) * 0.03,
            vy: 0.02 + this.engine.rand() * 0.03,
            vz: (this.engine.rand() - 0.5) * 0.03,
            r: spec.dustRgb[0] / 255,
            g: spec.dustRgb[1] / 255,
            b: spec.dustRgb[2] / 255,
            size: spec.dustSize,
            maxAgeTicks: 18,
            gravity: 0.002,
            drag: 0.94,
          });
        }

        if (
          elapsed % spec.ringSpawnIntervalTicks === 0 &&
          this.sentencingRingsSpawned < spec.maxRings
        ) {
          this.spawnSentencingRing(this.sentencingRingsSpawned);
          this.sentencingRingsSpawned += 1;
        }
      }

      if (elapsed >= spec.fallProtectionTicks) {
        this.sentencingStartTick = null;
      }
    }

    // 2. Verdict 115-tick choreography
    if (this.verdictStartTick !== null) {
      const elapsed = tick - this.verdictStartTick;
      const spec = HIERARCHY_HAMMER_SPEC.verdict;

      if (elapsed === spec.impactTick && !this.verdictImpactDone) {
        this.verdictImpactDone = true;
        this.executeVerdictTick60Impact();
      }

      if (elapsed >= spec.totalTicks) {
        // Guarantee complete debris cleanup at tick 115
        this.engine.clearDebris();
        this.verdictStartTick = null;
      }
    }

    // 3. Execution Skull 100-tick effect (1 particle/tick across 20 skull vertices)
    if (this.skullStartTick !== null) {
      const elapsed = tick - this.skullStartTick;
      const spec = HIERARCHY_HAMMER_SPEC.executionSkull;
      if (elapsed >= 1 && elapsed <= spec.durationTicks) {
        const tx = this.engine.target.x;
        const ty = this.engine.target.y + 1.35;
        const tz = this.engine.target.z;
        for (let i = 0; i < spec.particlesPerTick; i++) {
          const vIdx = Math.floor(
            this.engine.rand() * EXECUTION_SKULL_VERTICES_20.length,
          );
          const v = EXECUTION_SKULL_VERTICES_20[vIdx];
          const typeChoice =
            spec.particleTypes[
              Math.floor(this.engine.rand() * spec.particleTypes.length)
            ];
          const jitter = spec.jitterAmplitude;
          const color =
            typeChoice === 'WHITE_ASH'
              ? [0.88, 0.9, 0.94]
              : typeChoice === 'ASH'
                ? [0.46, 0.48, 0.52]
                : [0.18, 0.18, 0.22];
          this.engine.spawnParticle({
            kind: typeChoice,
            x: tx + v[0] + (this.engine.rand() - 0.5) * jitter * 2,
            y: ty + v[1] + (this.engine.rand() - 0.5) * jitter * 2,
            z: tz + v[2] + (this.engine.rand() - 0.5) * jitter * 2,
            vx: (this.engine.rand() - 0.5) * 0.008,
            vy: 0.012 + this.engine.rand() * 0.015,
            vz: (this.engine.rand() - 0.5) * 0.008,
            r: color[0],
            g: color[1],
            b: color[2],
            size: typeChoice === 'SMOKE' ? 1.5 : 1.05,
            maxAgeTicks: 24,
            gravity: -0.001,
            drag: 0.97,
          });
        }
      }
      if (elapsed >= spec.durationTicks) {
        this.skullStartTick = null;
      }
    }
  }

  private executeVerdictTick60Impact(): void {
    const spec = HIERARCHY_HAMMER_SPEC.verdict;
    const tx = this.engine.target.x;
    const ty = this.engine.target.y;
    const tz = this.engine.target.z;

    // Remove levitation and slam target to ground
    this.engine.target.levitationTicks = 0;
    this.engine.target.vy = -0.65;
    this.engine.target.hurtFlashTicks = 14;

    // Apply verified Verdict damage with Resistance mitigation
    const finalDamage = calculateVerdictResistanceDamage(
      spec.defaultDamageHp,
      this.verdictResistanceAmp,
    );
    this.engine.lastDamageAppliedHp = finalDamage;
    this.engine.target.healthHp = Math.max(
      0,
      Number((this.engine.target.healthHp - finalDamage).toFixed(2)),
    );

    // Impact audio
    this.engine.emitAudio('ENTITY_GENERIC_EXPLODE', 0.95, 0.85);
    this.engine.emitAudio('BLOCK_ANVIL_LAND', 0.85, 0.72);

    // 2 EXPLOSION_EMITTER & 2 GUST_EMITTER_LARGE
    for (let i = 0; i < 2; i++) {
      this.engine.spawnParticle({
        kind: 'EXPLOSION_EMITTER',
        x: tx + (i === 0 ? -0.35 : 0.35),
        y: 0.65,
        z: tz + (i === 0 ? 0.25 : -0.25),
        vx: 0,
        vy: 0.04,
        vz: 0,
        r: 1.0,
        g: 0.82,
        b: 0.42,
        size: 3.4,
        maxAgeTicks: 18,
        gravity: 0,
        drag: 0.95,
      });
      this.engine.spawnParticle({
        kind: 'GUST_EMITTER_LARGE',
        x: tx + (i === 0 ? 0.3 : -0.3),
        y: 0.4,
        z: tz,
        vx: 0,
        vy: 0.05,
        vz: 0,
        r: 0.88,
        g: 0.92,
        b: 0.98,
        size: 3.0,
        maxAgeTicks: 20,
        gravity: 0,
        drag: 0.94,
      });
    }

    // 48 ELECTRIC_SPARK particles using exact Fibonacci sphere formula
    // phi = acos(1 - 2 * (j + 0.5) / 48), theta = PI * (1 + sqrt(5)) * j, speed = 0.8
    const nSparks = spec.electricSparkCount;
    const goldenRatioAngle = Math.PI * (1 + Math.sqrt(5));
    for (let j = 0; j < nSparks; j++) {
      const phi = Math.acos(1 - (2 * (j + 0.5)) / nSparks);
      const theta = goldenRatioAngle * j;
      const sx = Math.sin(phi) * Math.cos(theta);
      const sy = Math.cos(phi);
      const sz = Math.sin(phi) * Math.sin(theta);
      // Scale speed 0.8 blocks/tick smoothly to simulation scale
      const speed = spec.electricSparkSpeed * 0.28;
      this.engine.spawnParticle({
        kind: 'ELECTRIC_SPARK',
        x: tx,
        y: Math.max(0.6, ty * 0.5),
        z: tz,
        vx: sx * speed,
        vy: sy * speed,
        vz: sz * speed,
        r: 0.95,
        g: 0.98,
        b: 1.0,
        size: 1.35,
        maxAgeTicks: 24,
        gravity: 0.012,
        drag: 0.92,
      });
    }

    // 80-point conical golden dust helix (10 levels x 8 angles)
    // h = (level / 10) * 2.0, r = 0.5 + h * 0.8, angle = level * 0.5 + p * 2 * PI / 8
    for (let level = 0; level < spec.helixLevels; level++) {
      const h = (level / spec.helixLevels) * 2.0;
      const r = 0.5 + h * 0.8;
      for (let p = 0; p < spec.helixAngles; p++) {
        const angle = level * 0.5 + (p * 2 * Math.PI) / spec.helixAngles;
        this.engine.spawnParticle({
          kind: 'DUST',
          x: tx + Math.cos(angle) * r,
          y: 0.15 + h,
          z: tz + Math.sin(angle) * r,
          vx: Math.cos(angle) * 0.025,
          vy: 0.025,
          vz: Math.sin(angle) * 0.025,
          r: spec.helixRgb[0] / 255,
          g: spec.helixRgb[1] / 255,
          b: spec.helixRgb[2] / 255,
          size: spec.helixParticleSize,
          maxAgeTicks: 32,
          gravity: 0.002,
          drag: 0.95,
        });
      }
    }

    // 36-point ground ring at radius 2.5 blocks
    this.engine.spawnGroundRing({
      x: tx,
      y: 0.06,
      z: tz,
      radius: spec.groundRingRadiusBlocks,
      points: spec.groundRingPoints,
      rotationRad: 0,
      rotationSpeedRadPerTick: Math.PI / 32,
      maxAgeTicks: 40,
      r: spec.helixRgb[0] / 255,
      g: spec.helixRgb[1] / 255,
      b: spec.helixRgb[2] / 255,
    });

    // 24 terrain debris blocks animated across ticks 60..115 (55 ticks)
    const variants = ['cobblestone', 'stone', 'dirt'] as const;
    for (let i = 0; i < spec.debrisCount; i++) {
      const ang = (i / spec.debrisCount) * Math.PI * 2 + (this.engine.rand() - 0.5) * 0.25;
      const speedH = this.engine.randRange(0.08, 0.22);
      const speedY = this.engine.randRange(0.32, 0.56);
      this.engine.spawnDebris({
        variant: variants[i % variants.length],
        x: tx + Math.cos(ang) * 0.35,
        y: 0.25,
        z: tz + Math.sin(ang) * 0.35,
        vx: Math.cos(ang) * speedH,
        vy: speedY,
        vz: Math.sin(ang) * speedH,
        rotX: 0,
        rotY: 0,
        rotZ: 0,
        scale: 1,
        maxAgeTicks: spec.totalTicks - spec.impactTick, // 55 ticks -> cleaned up at tick 115
      });
    }
  }
}
