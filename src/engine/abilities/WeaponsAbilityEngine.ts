import * as THREE from 'three';
import {
  WEAPONS_BY_ID,
  type TrailParticleKind,
  type WeaponAbilitySpec,
  type WeaponEnvironmentMode,
  type WeaponSoundCueId,
  type WeaponsSmpEntry,
} from '../../data/weaponsSmpRegistry';
import { createSeededRng } from './AbilitySimulationEngine';

export const WEAPONS_TPS = 20;
export const WEAPONS_TICK_SEC = 1 / WEAPONS_TPS;

export interface WeaponsSimParticle {
  id: number;
  kind: TrailParticleKind;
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

export type WeaponsBlockMaterialKind =
  | 'stone'
  | 'iron_ore'
  | 'gold_ore'
  | 'diamond_ore'
  | 'iron_block'
  | 'gold_block'
  | 'oak_log'
  | 'oak_leaves'
  | 'ice'
  | 'sculk';

export interface WeaponsSimDebris {
  id: number;
  kind: WeaponsBlockMaterialKind;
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

export interface WeaponsSimGroundRing {
  id: number;
  x: number;
  y: number;
  z: number;
  radius: number;
  expandPerTick: number;
  r: number;
  g: number;
  b: number;
  ageTicks: number;
  maxAgeTicks: number;
}

export interface WeaponsLightningBolt {
  id: number;
  x: number;
  y: number;
  z: number;
  height: number;
  colorHex: string;
  ageTicks: number;
  maxAgeTicks: number;
  seed: number;
}

export interface WeaponsTetherBeam {
  id: number;
  x1: number;
  y1: number;
  z1: number;
  x2: number;
  y2: number;
  z2: number;
  colorHex: string;
  ageTicks: number;
  maxAgeTicks: number;
}

export interface WeaponsWaterWave {
  id: number;
  x: number;
  y: number;
  z: number;
  prevX: number;
  prevZ: number;
  vx: number;
  vz: number;
  width: number;
  ageTicks: number;
  maxAgeTicks: number;
}

export interface WeaponsInteractiveBlock {
  id: number;
  kind: WeaponsBlockMaterialKind;
  x: number;
  y: number;
  z: number;
  broken: boolean;
  smelted: boolean;
  respawnTicks: number;
}

export interface WeaponsActiveEffect {
  id: string;
  label: string;
  remainingTicks: number;
  colorHex: string;
}

export interface WeaponsCasterState {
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
  pitchDeg: number; // -85..85 (-up, +down)
  healthHp: number;
  maxHealthHp: number;
  absorptionHp: number;
  hunger: number; // 0..20
  saturation: number; // 0..20
  swingTicks: number;
  heavySwing: boolean;
  blockingTicks: number;
  bowDrawTicks: number;
  tridentRaiseTicks: number;
  hurtFlashTicks: number;
  invisibleTicks: number;
  fallProtectionTicks: number;
  fireAuraTicks: number;
  symbioteArmedTicks: number;
  symbioteRampageTicks: number;
  symbioteCrashTicks: number;
  hasteMineModeTicks: number;
  mineEnchant: 'fortune' | 'silk_touch';
  smelterActiveTicks: number;
  auraHex: string | null;
  effects: WeaponsActiveEffect[];
}

export interface WeaponsTargetEntity {
  index: number;
  label: string;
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
  baseX: number;
  baseZ: number;
  startingHp: number;
  healthHp: number;
  maxHealthHp: number;
  hurtFlashTicks: number;
  levitationTicks: number;
  frozenTicks: number;
  cobwebTicks: number;
  fireTicks: number;
  infectedTicks: number;
  omenMarkedTicks: number;
  respawnTicks: number;
}

export interface StormcallFieldState {
  active: boolean;
  x: number;
  z: number;
  radius: number;
  remainingTicks: number;
  pulsesFired: number;
  totalPulses: number;
}

export interface WeaponsAudioCueEvent {
  sound: WeaponSoundCueId;
  volume: number;
  pitch: number;
  tick: number;
}

export interface WeaponsHudSnapshot {
  tick: number;
  weaponId: string;
  previewMode: boolean;
  targetMode: 'duel' | 'multi';
  kills: number;
  streak: number;
  caster: WeaponsCasterState;
  targets: WeaponsTargetEntity[];
  cooldownsRemainingTicks: Record<string, number>;
  cooldownTotalsTicks: Record<string, number>;
  statusMessage: string;
  stormcallActive: boolean;
  stormcallPulses: number;
  lastDamageDealtHp: number | null;
}

function particleColor(kind: TrailParticleKind, weapon: WeaponsSmpEntry): [number, number, number] {
  const c = new THREE.Color(weapon.visualFx.primaryHex);
  switch (kind) {
    case 'WITCH':
      return [0.68, 0.28, 0.96];
    case 'CRIT':
      return [0.95, 0.78, 0.35];
    case 'END_ROD':
      return [0.96, 0.94, 0.98];
    case 'REVERSE_PORTAL':
      return [0.46, 0.16, 0.85];
    case 'PORTAL':
      return [0.72, 0.36, 0.98];
    case 'SOUL_FIRE':
      return [0.22, 0.88, 0.95];
    case 'FLAME':
      return [0.98, 0.52, 0.14];
    case 'ELECTRIC_SPARK':
      return [0.78, 0.95, 1.0];
    case 'SNOWFLAKE':
      return [0.82, 0.95, 1.0];
    case 'CLOUD':
      return [0.88, 0.92, 0.96];
    case 'SPLASH':
      return [0.35, 0.75, 0.98];
    case 'SQUID_INK':
      return [0.12, 0.14, 0.16];
    case 'SMOKE':
      return [0.26, 0.26, 0.3];
    case 'SCULK_SOUL':
      return [0.18, 0.86, 0.84];
    case 'CHERRY_PETAL':
      return [0.96, 0.55, 0.78];
    case 'TOTEM':
      return [0.95, 0.84, 0.28];
    case 'ENCHANT':
      return [0.58, 0.88, 0.96];
    case 'WEB_SILK':
      return [0.92, 0.94, 0.96];
    case 'DRAGON_BREATH':
      return [0.82, 0.28, 0.95];
    case 'EMERALD_OMEN':
      return [0.24, 0.92, 0.62];
    default:
      return [c.r, c.g, c.b];
  }
}

export class WeaponsAbilityEngine {
  public tick = 0;
  public paused = false;
  public previewMode = false;
  public targetMode: 'duel' | 'multi' = 'multi';
  private accumulatorSec = 0;
  private rng = createSeededRng(4207);
  private nextId = 1;

  public activeWeapon: WeaponsSmpEntry = WEAPONS_BY_ID.weaving;
  public kills = 2;
  public streak = 2;

  public caster: WeaponsCasterState;
  public targets: WeaponsTargetEntity[] = [];
  public cooldowns = new Map<string, number>();
  public cooldownTotals = new Map<string, number>();
  public statusMessage = 'Ready — select an ability or strike.';
  public lastDamageDealtHp: number | null = null;

  public particles: WeaponsSimParticle[] = [];
  public debris: WeaponsSimDebris[] = [];
  public rings: WeaponsSimGroundRing[] = [];
  public bolts: WeaponsLightningBolt[] = [];
  public tethers: WeaponsTetherBeam[] = [];
  public waves: WeaponsWaterWave[] = [];
  public interactiveBlocks: WeaponsInteractiveBlock[] = [];
  public stormcall: StormcallFieldState = {
    active: false,
    x: 2.2,
    z: 0,
    radius: 6,
    remainingTicks: 0,
    pulsesFired: 0,
    totalPulses: 20,
  };

  private risingTideAirbornePending = false;
  private timberQueue: number[] = [];
  private timberTickAccum = 0;
  private snapshotDirty = true;

  private audioListeners = new Set<(cue: WeaponsAudioCueEvent) => void>();
  private snapshotListeners = new Set<(snap: WeaponsHudSnapshot) => void>();

  constructor(initialWeaponId = 'weaving') {
    this.caster = this.createDefaultCaster();
    this.setWeapon(initialWeaponId, true);
  }

  private createDefaultCaster(): WeaponsCasterState {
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
      pitchDeg: 0,
      healthHp: 20,
      maxHealthHp: 20,
      absorptionHp: 0,
      hunger: 18,
      saturation: 12,
      swingTicks: 0,
      heavySwing: false,
      blockingTicks: 0,
      bowDrawTicks: 0,
      tridentRaiseTicks: 0,
      hurtFlashTicks: 0,
      invisibleTicks: 0,
      fallProtectionTicks: 0,
      fireAuraTicks: 0,
      symbioteArmedTicks: 0,
      symbioteRampageTicks: 0,
      symbioteCrashTicks: 0,
      hasteMineModeTicks: 0,
      mineEnchant: 'fortune',
      smelterActiveTicks: 0,
      auraHex: null,
      effects: [],
    };
  }

  public onAudio(cb: (cue: WeaponsAudioCueEvent) => void): () => void {
    this.audioListeners.add(cb);
    return () => this.audioListeners.delete(cb);
  }

  public onSnapshot(cb: (snap: WeaponsHudSnapshot) => void): () => void {
    this.snapshotListeners.add(cb);
    cb(this.getSnapshot());
    return () => this.snapshotListeners.delete(cb);
  }

  private emitAudio(sound: WeaponSoundCueId, volume = 0.85, pitch = 1.0): void {
    const cue: WeaponsAudioCueEvent = { sound, volume, pitch, tick: this.tick };
    this.audioListeners.forEach((cb) => cb(cue));
  }

  public setWeapon(weaponId: string, resetArena = true): void {
    const entry = WEAPONS_BY_ID[weaponId] ?? WEAPONS_BY_ID.weaving;
    const prevId = this.activeWeapon?.id;
    this.activeWeapon = entry;

    // Default multi-target for AoE / Stormcall; 1v1 duel for precision range-checked voidfang
    if (entry.id === 'tidebreaker') {
      this.targetMode = 'multi';
    } else if (entry.id === 'voidfang') {
      this.targetMode = 'duel';
    }

    if (resetArena || prevId !== entry.id) {
      this.resetSimulation(false);
    }
    this.setupEnvironmentBlocks(entry.environmentMode, entry.id);
    this.statusMessage = `${entry.name} equipped.`;
    this.markDirty();
  }

  public setTargetMode(mode: 'duel' | 'multi'): void {
    this.targetMode = mode;
    this.buildTargets();
    this.markDirty();
  }

  public setPreviewMode(enabled: boolean): void {
    this.previewMode = enabled;
    this.statusMessage = enabled
      ? 'Preview Animation enabled — cooldowns & kill gates bypassed.'
      : 'Authentic ruleset active — cooldowns & progression enforced.';
    this.markDirty();
  }

  public setPitchDeg(pitchDeg: number): void {
    this.caster.pitchDeg = THREE.MathUtils.clamp(pitchDeg, -85, 85);
    this.markDirty();
  }

  public setTargetPosition(index: number, x: number, z: number): void {
    const t = this.targets[index];
    if (!t) return;
    t.x = THREE.MathUtils.clamp(x, -5.2, 8.2);
    t.z = THREE.MathUtils.clamp(z, -4.4, 4.4);
    t.baseX = t.x;
    t.baseZ = t.z;
    t.prevX = t.x;
    t.prevZ = t.z;
    this.markDirty();
  }

  public incrementKills(): void {
    this.kills = Math.min(6, this.kills + 1);
    this.streak = Math.min(4, this.streak + 1);
    this.emitAudio('LEVELUP', 0.6, 1.0);
    this.statusMessage = `Elimination recorded (${this.kills} kills · ${this.streak} streak).`;
    this.markDirty();
  }

  public simulateDeath(): void {
    this.streak = 0;
    this.caster.hurtFlashTicks = 10;
    this.emitAudio('HEARTBEAT_CRASH', 0.85, 0.85);
    this.statusMessage = 'Death simulated — Impact Streak reset to 0.';
    this.markDirty();
  }

  public resetProgression(): void {
    this.kills = 0;
    this.streak = 0;
    this.statusMessage = 'Progression reset to 0 kills / 0 streak.';
    this.markDirty();
  }

  public resetSimulation(clearProgress = false): void {
    this.tick = 0;
    this.accumulatorSec = 0;
    this.rng = createSeededRng(4207);
    this.caster = this.createDefaultCaster();
    this.cooldowns.clear();
    this.cooldownTotals.clear();
    this.particles = [];
    this.debris = [];
    this.rings = [];
    this.bolts = [];
    this.tethers = [];
    this.waves = [];
    this.timberQueue = [];
    this.risingTideAirbornePending = false;
    this.lastDamageDealtHp = null;
    this.stormcall = {
      active: false,
      x: 2.2,
      z: 0,
      radius: 6,
      remainingTicks: 0,
      pulsesFired: 0,
      totalPulses: 20,
    };
    if (clearProgress) {
      this.kills = 0;
      this.streak = 0;
    }
    this.buildTargets();
    this.setupEnvironmentBlocks(this.activeWeapon.environmentMode, this.activeWeapon.id);
    this.markDirty();
  }

  private buildTargets(): void {
    if (this.targetMode === 'duel') {
      this.targets = [
        this.createTarget(0, 'Target Alpha', 2.0, 0, 20),
      ];
    } else {
      // Varied starting HP so Stormcall's 2-highest-current-HP prioritization is immediately observable!
      this.targets = [
        this.createTarget(0, 'Sentinel A', 2.1, -1.65, 20),
        this.createTarget(1, 'Sentinel B', 2.5, 0.15, 16),
        this.createTarget(2, 'Sentinel C', 1.85, 1.85, 12),
        this.createTarget(3, 'Sentinel D', 3.45, -0.55, 8),
      ];
    }
  }

  private createTarget(
    index: number,
    label: string,
    x: number,
    z: number,
    hp: number,
  ): WeaponsTargetEntity {
    return {
      index,
      label,
      x,
      y: 0,
      z,
      prevX: x,
      prevY: 0,
      prevZ: z,
      vx: 0,
      vy: 0,
      vz: 0,
      yaw: -Math.PI * 0.5,
      baseX: x,
      baseZ: z,
      startingHp: hp,
      healthHp: hp,
      maxHealthHp: Math.max(20, hp),
      hurtFlashTicks: 0,
      levitationTicks: 0,
      frozenTicks: 0,
      cobwebTicks: 0,
      fireTicks: 0,
      infectedTicks: 0,
      omenMarkedTicks: 0,
      respawnTicks: 0,
    };
  }

  private setupEnvironmentBlocks(
    mode: WeaponEnvironmentMode,
    weaponId: string,
  ): void {
    this.interactiveBlocks = [];
    this.timberQueue = [];

    if (mode === 'mining') {
      const matOrder: WeaponsBlockMaterialKind[] =
        weaponId === 'smelter'
          ? ['iron_ore', 'gold_ore', 'stone', 'iron_ore', 'gold_ore', 'stone', 'iron_ore', 'gold_ore', 'stone']
          : ['stone', 'diamond_ore', 'stone', 'iron_ore', 'stone', 'gold_ore', 'stone', 'diamond_ore', 'stone'];
      let idx = 0;
      for (let row = 0; row < 3; row++) {
        for (let col = -1; col <= 1; col++) {
          this.interactiveBlocks.push({
            id: this.nextId++,
            kind: matOrder[idx % matOrder.length],
            x: 2.35,
            y: 0.45 + row * 0.92,
            z: col * 0.92,
            broken: false,
            smelted: false,
            respawnTicks: 0,
          });
          idx += 1;
        }
      }
    } else if (mode === 'forest') {
      // 5 trunk logs
      for (let h = 0; h < 5; h++) {
        this.interactiveBlocks.push({
          id: this.nextId++,
          kind: 'oak_log',
          x: 2.5,
          y: 0.45 + h * 0.92,
          z: 0,
          broken: false,
          smelted: false,
          respawnTicks: 0,
        });
      }
      // Compact oak canopy
      const leafCoords: Array<[number, number, number]> = [
        [-1, 3, 0], [1, 3, 0], [0, 3, -1], [0, 3, 1],
        [-1, 3, -1], [1, 3, 1], [-1, 3, 1], [1, 3, -1],
        [-1, 4, 0], [1, 4, 0], [0, 4, -1], [0, 4, 1],
        [0, 5, 0],
      ];
      for (const [dx, dy, dz] of leafCoords) {
        this.interactiveBlocks.push({
          id: this.nextId++,
          kind: 'oak_leaves',
          x: 2.5 + dx * 0.92,
          y: 0.45 + dy * 0.92,
          z: dz * 0.92,
          broken: false,
          smelted: false,
          respawnTicks: 0,
        });
      }
    } else if (mode === 'fire' && weaponId === 'smelter') {
      const ores: WeaponsBlockMaterialKind[] = ['iron_ore', 'gold_ore', 'iron_ore', 'gold_ore'];
      for (let i = 0; i < ores.length; i++) {
        this.interactiveBlocks.push({
          id: this.nextId++,
          kind: ores[i],
          x: 2.2 + (i % 2) * 1.0,
          y: 0.45 + Math.floor(i / 2) * 0.92,
          z: (i % 2 === 0 ? -0.6 : 0.6),
          broken: false,
          smelted: false,
          respawnTicks: 0,
        });
      }
    }
  }

  private getLivingTargets(): WeaponsTargetEntity[] {
    return this.targets.filter((t) => t.healthHp > 0 && t.respawnTicks === 0);
  }

  private getNearestLivingTarget(): { target: WeaponsTargetEntity; distBlocks: number } | null {
    const living = this.getLivingTargets();
    if (living.length === 0) return null;

    let best = living[0];
    let bestDist = Infinity;
    for (const t of living) {
      // Scale world spacing cleanly to Minecraft block units (1 arena unit ≈ 1.4 blocks for tactical preview)
      const dx = t.x - this.caster.x;
      const dz = t.z - this.caster.z;
      const d = Math.hypot(dx, dz) * 1.4;
      if (d < bestDist) {
        bestDist = d;
        best = t;
      }
    }
    return { target: best, distBlocks: bestDist };
  }

  private applyEffect(id: string, label: string, ticks: number, colorHex: string): void {
    const existing = this.caster.effects.find((e) => e.id === id);
    if (existing) {
      existing.label = label;
      existing.remainingTicks = Math.max(existing.remainingTicks, ticks);
      existing.colorHex = colorHex;
    } else {
      this.caster.effects.push({ id, label, remainingTicks: ticks, colorHex });
    }
  }

  private damageTarget(
    target: WeaponsTargetEntity,
    hp: number,
    knockbackScale = 0.22,
    particleKind?: TrailParticleKind,
  ): void {
    if (target.healthHp <= 0) return;

    const bonusMultiplier = target.omenMarkedTicks > 0 ? 1.25 : 1.0;
    const finalHp = Number((hp * bonusMultiplier).toFixed(2));
    target.healthHp = Math.max(0, Number((target.healthHp - finalHp).toFixed(2)));
    target.hurtFlashTicks = 10;
    this.lastDamageDealtHp = finalHp;

    const dx = target.x - this.caster.x;
    const dz = target.z - this.caster.z;
    const len = Math.max(0.001, Math.hypot(dx, dz));
    target.vx += (dx / len) * knockbackScale;
    target.vz += (dz / len) * knockbackScale;
    target.vy = Math.max(target.vy, Math.min(0.24, knockbackScale * 0.65));

    // Rampage lifesteal
    if (this.caster.symbioteRampageTicks > 0) {
      this.caster.healthHp = Math.min(
        this.caster.maxHealthHp,
        this.caster.healthHp + 1,
      );
    }

    const pKind = particleKind ?? this.activeWeapon.visualFx.hitEffect;
    this.spawnBurstParticles(pKind, target.x, target.y + 1.1, target.z, 14, 0.16);

    if (target.healthHp <= 0) {
      target.respawnTicks = 45;
      this.emitAudio('LEVELUP', 0.45, 0.72);
    }
  }

  private spawnBurstParticles(
    kind: TrailParticleKind,
    x: number,
    y: number,
    z: number,
    count: number,
    speed = 0.15,
  ): void {
    const [r, g, b] = particleColor(kind, this.activeWeapon);
    for (let i = 0; i < count; i++) {
      const ang = this.rng() * Math.PI * 2;
      const elev = (this.rng() - 0.35) * Math.PI * 0.5;
      const sp = speed * (0.45 + this.rng() * 0.85);
      this.spawnParticle({
        kind,
        x: x + (this.rng() - 0.5) * 0.25,
        y: y + (this.rng() - 0.5) * 0.25,
        z: z + (this.rng() - 0.5) * 0.25,
        vx: Math.cos(ang) * Math.cos(elev) * sp,
        vy: Math.sin(elev) * sp + 0.04,
        vz: Math.sin(ang) * Math.cos(elev) * sp,
        r,
        g,
        b,
        size: 1.0 + this.rng() * 0.6,
        maxAgeTicks: 14 + Math.floor(this.rng() * 14),
        gravity: 0.008,
        drag: 0.92,
      });
    }
  }

  private spawnParticle(
    p: Omit<WeaponsSimParticle, 'id' | 'prevX' | 'prevY' | 'prevZ' | 'ageTicks'>,
  ): void {
    if (this.particles.length >= 750) {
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

  private spawnDebris(
    kind: WeaponsBlockMaterialKind,
    x: number,
    y: number,
    z: number,
    vx: number,
    vy: number,
    vz: number,
    maxAgeTicks = 32,
  ): void {
    if (this.debris.length >= 90) {
      this.debris.shift();
    }
    this.debris.push({
      id: this.nextId++,
      kind,
      x,
      y,
      z,
      prevX: x,
      prevY: y,
      prevZ: z,
      vx,
      vy,
      vz,
      rotX: 0,
      rotY: 0,
      rotZ: 0,
      scale: 0.32,
      ageTicks: 0,
      maxAgeTicks,
    });
  }

  private spawnRing(
    x: number,
    z: number,
    radius: number,
    expandPerTick: number,
    colorHex: string,
    maxAgeTicks = 24,
  ): void {
    const c = new THREE.Color(colorHex);
    this.rings.push({
      id: this.nextId++,
      x,
      y: 0.06,
      z,
      radius,
      expandPerTick,
      r: c.r,
      g: c.g,
      b: c.b,
      ageTicks: 0,
      maxAgeTicks,
    });
  }

  private spawnBolt(x: number, z: number, colorHex: string, height = 8.5): void {
    this.bolts.push({
      id: this.nextId++,
      x,
      y: 0,
      z,
      height,
      colorHex,
      ageTicks: 0,
      maxAgeTicks: 10,
      seed: Math.floor(this.rng() * 99999),
    });
  }

  private spawnTether(
    x1: number,
    y1: number,
    z1: number,
    x2: number,
    y2: number,
    z2: number,
    colorHex: string,
    maxAgeTicks = 16,
  ): void {
    this.tethers.push({
      id: this.nextId++,
      x1,
      y1,
      z1,
      x2,
      y2,
      z2,
      colorHex,
      ageTicks: 0,
      maxAgeTicks,
    });
  }

  public triggerPrimaryMelee(): void {
    const w = this.activeWeapon;
    this.caster.swingTicks = w.visualFx.heavyArc ? 10 : 7;
    this.caster.heavySwing = w.visualFx.heavyArc;
    this.emitAudio(w.visualFx.swingSound, 0.78, 1.0);

    // Check if there is a Left Click ability on this weapon
    const leftClickAbility = w.abilities.find((a) => a.trigger === 'Left Click');
    if (leftClickAbility) {
      this.activateAbility(leftClickAbility.id);
      return;
    }

    // Check if Wither Symbiote infection is armed!
    if (w.id === 'wither_symbiote' && this.caster.symbioteArmedTicks > 0) {
      const nearest = this.getNearestLivingTarget();
      if (nearest) {
        this.caster.symbioteArmedTicks = 0;
        this.damageTarget(nearest.target, 2, 0.2, 'SOUL_FIRE');
        nearest.target.infectedTicks = 160; // 8s infection
        this.emitAudio('WITHER_SHOOT', 0.9, 1.0);
        this.statusMessage = `Symbiote infected ${nearest.target.label} (2 HP hit · 8s timer). Press F again to detonate early.`;
        this.markDirty();
        return;
      }
    }

    // Standard melee hit with weapon VFX
    const nearest = this.getNearestLivingTarget();
    if (nearest) {
      if (w.environmentMode === 'mining' && this.interactiveBlocks.some((b) => !b.broken)) {
        this.breakMiningBlocks(w.id === 'haste' && this.caster.hasteMineModeTicks > 0 ? 9 : 1);
      }
      this.damageTarget(nearest.target, 5, 0.22);
      this.emitAudio(w.visualFx.hitSound, 0.8, 1.0);
      this.statusMessage = `${w.name} strike hit ${nearest.target.label}.`;
      this.markDirty();
    }
  }

  private breakMiningBlocks(maxBlocks: number): void {
    let brokenNow = 0;
    for (const block of this.interactiveBlocks) {
      if (block.broken) continue;
      block.broken = true;
      block.respawnTicks = 80;
      brokenNow += 1;
      const dropCount = this.caster.mineEnchant === 'fortune' ? 3 : 1;
      for (let i = 0; i < dropCount; i++) {
        this.spawnDebris(
          this.caster.mineEnchant === 'silk_touch' ? block.kind : block.kind,
          block.x + (this.rng() - 0.5) * 0.25,
          block.y,
          block.z + (this.rng() - 0.5) * 0.25,
          (this.rng() - 0.5) * 0.14,
          0.16 + this.rng() * 0.15,
          (this.rng() - 0.5) * 0.14,
          36,
        );
      }
      if (brokenNow >= maxBlocks) break;
    }
    if (brokenNow > 0) {
      this.emitAudio('STONE_BREAK', 0.85, 1.0);
    }
  }

  public activateByTrigger(trigger: 'F' | 'Shift + F' | 'Left Click'): void {
    const w = this.activeWeapon;
    if (trigger === 'Left Click') {
      this.triggerPrimaryMelee();
      return;
    }

    const match = w.abilities.find((a) => a.trigger === trigger);
    if (match) {
      this.activateAbility(match.id);
    } else if (trigger === 'Shift + F' && w.abilities.length === 1) {
      this.statusMessage = `${w.name} uses ${w.abilities[0].trigger} (${w.abilities[0].name}).`;
      this.markDirty();
    }
  }

  public activateAbility(abilityId: string): void {
    const w = this.activeWeapon;
    const spec: WeaponAbilitySpec | undefined = w.abilities.find(
      (a) => a.id === abilityId,
    );
    if (!spec) return;

    // 1. Special exception: Wither Symbiote early detonation by pressing F while target infected
    if (abilityId === 'symbiote_infection') {
      const infectedTarget = this.targets.find((t) => t.infectedTicks > 0 && t.healthHp > 0);
      if (infectedTarget) {
        this.detonateSymbioteTarget(infectedTarget, true);
        return;
      }
    }

    // 2. Enforce progression kill/streak unlock unless previewMode is active
    if (!this.previewMode && spec.unlockKillsRequired !== undefined) {
      if (w.id === 'impact') {
        if (this.streak < spec.unlockKillsRequired) {
          this.statusMessage = `Locked: requires ${spec.unlockKillsRequired}-kill streak (current streak: ${this.streak}).`;
          this.emitAudio('SHIELD_BLOCK', 0.5, 0.7);
          this.markDirty();
          return;
        }
      } else if (this.kills < spec.unlockKillsRequired) {
        this.statusMessage = `Locked: requires ${spec.unlockKillsRequired} kills (current: ${this.kills}).`;
        this.emitAudio('SHIELD_BLOCK', 0.5, 0.7);
        this.markDirty();
        return;
      }
    }

    // 3. Enforce cooldown unless previewMode is active
    const cdRemaining = this.cooldowns.get(abilityId) ?? 0;
    if (!this.previewMode && cdRemaining > 0) {
      this.statusMessage = `${spec.name} cooling down (${(cdRemaining / 20).toFixed(1)}s remaining).`;
      this.markDirty();
      return;
    }

    // Apply Level 2 0.8x cooldown reduction when 4 kills reached (for weaving / strength / supported)
    let effectiveCdSec = spec.cooldownSec;
    if (spec.supportsLevel2CooldownScale && this.kills >= 4) {
      effectiveCdSec = Number((spec.cooldownSec * 0.8).toFixed(1));
    }
    const cdTicks = Math.round(effectiveCdSec * WEAPONS_TPS);
    if (!this.previewMode && cdTicks > 0) {
      this.cooldowns.set(abilityId, cdTicks);
      this.cooldownTotals.set(abilityId, cdTicks);
    }

    // Trigger swing / audio base
    this.caster.swingTicks = w.visualFx.heavyArc ? 10 : 8;
    this.caster.heavySwing = w.visualFx.heavyArc;
    this.emitAudio(w.visualFx.abilitySound, 0.85, 1.0);

    const nearest = this.getNearestLivingTarget();
    const fxHex = w.visualFx.primaryHex;

    switch (abilityId) {
      // 01 Weaving
      case 'weave_cobweb': {
        if (!nearest) break;
        const lv2Note = this.kills >= 4 ? ' [Lv2 0.8x CD]' : '';
        const roll = this.rng();
        this.damageTarget(nearest.target, 6, 0.16, 'WEB_SILK');
        if (this.previewMode || roll <= 0.3) {
          nearest.target.cobwebTicks = 80; // 4s
          this.spawnRing(nearest.target.x, nearest.target.z, 0.9, 0.03, '#D8DEE6', 25);
          this.statusMessage = `Weaving Cobweb triggered (30% chance succeeded) — trapped 4s${lv2Note}.`;
        } else {
          this.statusMessage = `Strike hit 6 HP (30% cobweb roll missed — strike again)${lv2Note}.`;
        }
        break;
      }

      // 02 Resistance
      case 'iron_bastion': {
        this.applyEffect('resistance', 'Resistance II', 120, fxHex);
        this.caster.auraHex = fxHex;
        this.spawnRing(this.caster.x, this.caster.z, 0.8, 0.08, fxHex, 24);
        this.spawnBurstParticles('CRIT', this.caster.x, 1.1, this.caster.z, 18, 0.18);
        this.statusMessage = 'Iron Bastion active — Resistance II for 6s.';
        break;
      }

      // 03 Speed
      case 'chrono_surge': {
        this.applyEffect('speed', 'Speed III', 100, fxHex);
        this.caster.vx = 0.28;
        this.caster.auraHex = fxHex;
        this.spawnBurstParticles('CLOUD', this.caster.x, 0.9, this.caster.z, 18, 0.2);
        this.statusMessage = 'Chrono Surge — Speed III for 5s.';
        break;
      }

      // 04 Invisibility
      case 'phantom_veil': {
        this.caster.invisibleTicks = 160; // 8s
        this.applyEffect('invisibility', 'Invisibility', 160, fxHex);
        this.spawnBurstParticles('SMOKE', this.caster.x, 1.0, this.caster.z, 22, 0.16);
        this.statusMessage = 'Phantom Veil active — caster concealed for 8s.';
        break;
      }

      // 05 Regeneration
      case 'vital_pulse': {
        this.caster.healthHp = Math.min(this.caster.maxHealthHp, this.caster.healthHp + 4);
        this.applyEffect('regeneration', 'Regen II', 120, fxHex);
        this.caster.auraHex = fxHex;
        this.spawnRing(this.caster.x, this.caster.z, 0.6, 0.07, fxHex, 24);
        this.spawnBurstParticles('TOTEM', this.caster.x, 1.1, this.caster.z, 18, 0.14);
        this.statusMessage = 'Vital Pulse — +2 hearts instant heal & Regeneration II.';
        break;
      }

      // 06 Saturation
      case 'feast_restore': {
        this.caster.hunger = 20;
        this.caster.saturation = 20;
        this.applyEffect('saturation', 'Saturated', 100, fxHex);
        this.spawnBurstParticles('TOTEM', this.caster.x, 1.15, this.caster.z, 16, 0.14);
        this.statusMessage = 'Royal Feast — hunger & saturation restored to 20/20.';
        break;
      }

      // 07 Mining Pickaxe
      case 'mine_mode': {
        this.caster.hasteMineModeTicks = 240; // 12s
        this.applyEffect('haste', `3x3 ${this.caster.mineEnchant === 'fortune' ? 'Fortune' : 'Silk'}`, 240, fxHex);
        this.breakMiningBlocks(9);
        this.statusMessage = `3x3 Quarry mined (${this.caster.mineEnchant === 'fortune' ? 'Fortune III bonus drops' : 'Silk Touch intact blocks'}).`;
        break;
      }
      case 'enchant_toggle': {
        this.caster.mineEnchant =
          this.caster.mineEnchant === 'fortune' ? 'silk_touch' : 'fortune';
        this.emitAudio('LEVELUP', 0.65, 1.15);
        this.statusMessage = `Pickaxe enchantment switched to ${this.caster.mineEnchant === 'fortune' ? 'Fortune III' : 'Silk Touch'}.`;
        break;
      }

      // 08 Strength
      case 'berserk': {
        const lv2Note = this.kills >= 4 ? ' [Lv2 0.8x CD]' : '';
        this.applyEffect('strength', 'Strength II', 160, fxHex);
        this.caster.auraHex = fxHex;
        this.spawnRing(this.caster.x, this.caster.z, 0.7, 0.09, fxHex, 22);
        this.spawnBurstParticles('FLAME', this.caster.x, 1.0, this.caster.z, 20, 0.18);
        this.statusMessage = `Berserk Surge — Strength II active for 8s${lv2Note}.`;
        break;
      }

      // 09 Dash
      case 'blink_dash': {
        this.caster.vx = 0.56;
        this.spawnTether(this.caster.x, 1.0, this.caster.z, this.caster.x + 2.4, 1.0, this.caster.z, fxHex, 12);
        if (nearest && nearest.distBlocks <= 8.5) {
          this.damageTarget(nearest.target, 4, 0.25, 'END_ROD');
        }
        this.spawnBurstParticles('END_ROD', this.caster.x, 1.0, this.caster.z, 18, 0.2);
        this.statusMessage = 'Blink Dash pierced through combat line (4 HP path strike).';
        break;
      }

      // 10 Void Sword
      case 'void_slash': {
        if (!nearest || nearest.distBlocks > 10) {
          if (!this.previewMode) {
            this.cooldowns.delete(abilityId);
          }
          this.statusMessage = `Target out of 10-block Void Slash range (${nearest ? nearest.distBlocks.toFixed(1) : '∞'}b). Move target closer.`;
          this.markDirty();
          return;
        }
        this.spawnTether(this.caster.x, 1.15, this.caster.z, nearest.target.x, 1.15, nearest.target.z, fxHex, 14);
        this.damageTarget(nearest.target, 5, 0.34, 'WITCH');
        this.spawnBurstParticles('CRIT', nearest.target.x, 1.1, nearest.target.z, 14, 0.22);
        this.spawnBurstParticles('END_ROD', nearest.target.x, 1.25, nearest.target.z, 10, 0.18);
        this.statusMessage = `Void Slash struck ${nearest.target.label} (${nearest.distBlocks.toFixed(1)}b) for 5 HP + knockback.`;
        break;
      }
      case 'void_pull': {
        if (!nearest || nearest.distBlocks > 10) {
          if (!this.previewMode) {
            this.cooldowns.delete(abilityId);
          }
          this.statusMessage = `Void Pull failed: target beyond 10-block range (${nearest ? nearest.distBlocks.toFixed(1) : '∞'}b).`;
          this.markDirty();
          return;
        }
        const dx = this.caster.x - nearest.target.x;
        const dz = this.caster.z - nearest.target.z;
        const len = Math.max(0.001, Math.hypot(dx, dz));
        nearest.target.vx = (dx / len) * 0.42;
        nearest.target.vz = (dz / len) * 0.42;
        nearest.target.vy = 0.22;
        this.spawnTether(nearest.target.x, 1.1, nearest.target.z, this.caster.x, 1.1, this.caster.z, fxHex, 18);
        this.spawnBurstParticles('REVERSE_PORTAL', nearest.target.x, 1.0, nearest.target.z, 22, 0.18);
        this.spawnBurstParticles('PORTAL', this.caster.x, 1.0, this.caster.z, 14, 0.14);
        this.statusMessage = `Void Pull drew ${nearest.target.label} (${nearest.distBlocks.toFixed(1)}b) into melee range.`;
        break;
      }

      // 11 Storm Sword
      case 'tempest_cleave': {
        for (const t of this.getLivingTargets()) {
          if (Math.hypot(t.x - this.caster.x, t.z - this.caster.z) <= 5.5) {
            this.damageTarget(t, 6, 0.32, 'ELECTRIC_SPARK');
            this.spawnBolt(t.x, t.z, fxHex, 7);
          }
        }
        this.spawnRing(this.caster.x, this.caster.z, 0.9, 0.22, fxHex, 22);
        this.statusMessage = 'Tempest Cleave discharged across arc.';
        break;
      }
      case 'gale_surge': {
        this.caster.vx = 0.46;
        this.caster.vy = 0.34;
        this.caster.fallProtectionTicks = 80;
        this.spawnRing(this.caster.x, this.caster.z, 0.8, 0.12, '#EAF7FF', 18);
        this.statusMessage = 'Gale Surge launched caster airborne with fall protection.';
        break;
      }

      // 12 Frost Sword
      case 'glacial_nova': {
        for (const t of this.getLivingTargets()) {
          this.damageTarget(t, 4, 0.12, 'SNOWFLAKE');
          t.frozenTicks = 100; // 5s
        }
        this.spawnRing(this.caster.x, this.caster.z, 0.6, 0.24, fxHex, 26);
        this.statusMessage = 'Glacial Nova froze arena targets for 5 seconds.';
        break;
      }
      case 'frostbite_hit': {
        if (nearest) {
          this.damageTarget(nearest.target, 5, 0.16, 'SNOWFLAKE');
          nearest.target.frozenTicks = 60;
          this.statusMessage = `Frostbite chilled ${nearest.target.label} (5 HP · 3s slow).`;
        }
        break;
      }

      // 13 Scythe
      case 'reaper_sweep': {
        for (const t of this.getLivingTargets()) {
          this.damageTarget(t, 6, 0.2, 'SOUL_FIRE');
        }
        this.caster.healthHp = Math.min(this.caster.maxHealthHp, this.caster.healthHp + 3);
        this.spawnRing(this.caster.x, this.caster.z, 0.9, 0.2, fxHex, 20);
        this.statusMessage = 'Reaper Sweep harvested living targets & restored 1.5 hearts.';
        break;
      }

      // 14 Fire Shield
      case 'flame_parry': {
        this.caster.blockingTicks = 80; // 4s
        this.caster.fireAuraTicks = 80;
        this.applyEffect('fire_res', 'Flame Bastion', 80, fxHex);
        this.spawnRing(this.caster.x, this.caster.z, 0.7, 0.14, fxHex, 22);
        for (const t of this.getLivingTargets()) {
          if (Math.hypot(t.x - this.caster.x, t.z - this.caster.z) <= 4.8) {
            this.damageTarget(t, 4, 0.34, 'FLAME');
            t.fireTicks = 80;
          }
        }
        this.statusMessage = 'Flame Parry ignited nearby attackers & raised thermal shield.';
        break;
      }

      // 15 Flight Sword
      case 'skyward_soar': {
        this.caster.vy = 0.54;
        this.caster.vx = 0.25;
        this.caster.fallProtectionTicks = 120;
        this.applyEffect('flight', 'Skyward Soar', 120, fxHex);
        this.spawnBurstParticles('END_ROD', this.caster.x, 1.0, this.caster.z, 22, 0.2);
        this.statusMessage = 'Skyward Soar launched upward with 6s fall immunity.';
        break;
      }

      // 16 Lightning Sword
      case 'thunder_strike': {
        const target = nearest?.target;
        if (target) {
          this.spawnBolt(target.x, target.z, fxHex, 9.5);
          this.damageTarget(target, 6, 0.26, 'ELECTRIC_SPARK');
          this.spawnRing(target.x, target.z, 0.4, 0.16, fxHex, 18);
          this.statusMessage = `Lightning Sword smote ${target.label} for 6 HP.`;
        }
        break;
      }

      // 17 Cobweb Axe
      case 'web_snare': {
        if (nearest) {
          this.spawnTether(this.caster.x, 1.2, this.caster.z, nearest.target.x, 1.0, nearest.target.z, '#EFF3F8', 14);
          this.damageTarget(nearest.target, 3, 0.08, 'WEB_SILK');
          nearest.target.cobwebTicks = 80;
          this.statusMessage = `Web Snare bound ${nearest.target.label} for 4s.`;
        }
        break;
      }

      // 18 Gravity Axe
      case 'singularity_slam': {
        const cx = nearest?.target.x ?? 2.0;
        const cz = nearest?.target.z ?? 0;
        for (const t of this.getLivingTargets()) {
          const dx = cx - t.x;
          const dz = cz - t.z;
          t.vx += dx * 0.28;
          t.vz += dz * 0.28;
          this.damageTarget(t, 6, 0.08, 'REVERSE_PORTAL');
        }
        this.spawnRing(cx, cz, 2.8, -0.1, fxHex, 24);
        this.statusMessage = 'Singularity Slam imploded gravity well for 6 HP.';
        break;
      }
      case 'levitation_crush': {
        for (const t of this.getLivingTargets()) {
          t.levitationTicks = 50; // 2.5s
          this.damageTarget(t, 5, 0.04, 'WITCH');
        }
        this.statusMessage = 'Levitation Crush suspended targets for 2.5s before drop.';
        break;
      }

      // 19 Grapple Bow
      case 'grapple_shot': {
        this.caster.bowDrawTicks = 12;
        if (nearest) {
          this.spawnTether(this.caster.x, 1.25, this.caster.z, nearest.target.x, 1.15, nearest.target.z, '#F0B65E', 20);
          const dx = nearest.target.x - this.caster.x;
          const dz = nearest.target.z - this.caster.z;
          this.caster.vx = dx * 0.24;
          this.caster.vz = dz * 0.24;
          this.caster.vy = 0.24;
          this.caster.fallProtectionTicks = 60;
          this.damageTarget(nearest.target, 4, 0.14, 'CRIT');
          this.statusMessage = `Grapple Shot tethered & pulled caster toward ${nearest.target.label}.`;
        }
        break;
      }

      // 20 Dash Mace
      case 'thunder_dash': {
        this.caster.vx = 0.58;
        this.caster.vy = 0.36;
        this.caster.fallProtectionTicks = 80;
        this.spawnBolt(this.caster.x + 1.4, this.caster.z, fxHex, 7);
        this.spawnBurstParticles('ELECTRIC_SPARK', this.caster.x, 1.0, this.caster.z, 22, 0.22);
        this.statusMessage = 'Thunder Dash surged forward with storm trail.';
        break;
      }
      case 'kinetic_smash': {
        if (nearest) {
          this.caster.vy = -0.35;
          this.damageTarget(nearest.target, 9, 0.42, 'CLOUD');
          this.spawnRing(nearest.target.x, nearest.target.z, 0.5, 0.22, fxHex, 20);
          this.statusMessage = `Kinetic Smash crushed ${nearest.target.label} for 9 HP.`;
        }
        break;
      }

      // 21 Ban Hammer
      case 'ban_verdict': {
        if (nearest) {
          this.spawnBolt(nearest.target.x, nearest.target.z, '#FFB44C', 9);
          this.damageTarget(nearest.target, 8, 0.46, 'FLAME');
          this.spawnRing(nearest.target.x, nearest.target.z, 0.6, 0.24, fxHex, 26);
          for (let i = 0; i < 8; i++) {
            const a = (i / 8) * Math.PI * 2;
            this.spawnDebris('stone', nearest.target.x, 0.3, nearest.target.z, Math.cos(a) * 0.16, 0.26, Math.sin(a) * 0.16, 28);
          }
          this.statusMessage = `Ban Verdict struck ${nearest.target.label} for 8 HP.`;
        }
        break;
      }

      // 22 Smelter Pickaxe
      case 'auto_smelt_pulse': {
        this.caster.smelterActiveTicks = 160;
        let smeltedCount = 0;
        for (const b of this.interactiveBlocks) {
          if (!b.broken && (b.kind === 'iron_ore' || b.kind === 'gold_ore')) {
            b.kind = b.kind === 'gold_ore' ? 'gold_block' : 'iron_block';
            b.smelted = true;
            smeltedCount += 1;
            this.spawnBurstParticles('FLAME', b.x, b.y + 0.3, b.z, 10, 0.12);
          }
        }
        if (smeltedCount === 0) {
          this.setupEnvironmentBlocks(w.environmentMode, w.id);
          smeltedCount = this.interactiveBlocks.length;
        }
        this.statusMessage = `Thermal Smelt converted ${smeltedCount} ore veins directly into ingots.`;
        break;
      }

      // 23 Lumberjack Axe
      case 'timber_fell': {
        const trunkIds = this.interactiveBlocks
          .filter((b) => b.kind === 'oak_log' && !b.broken)
          .sort((a, b) => a.y - b.y)
          .map((b) => b.id);
        if (trunkIds.length === 0) {
          this.setupEnvironmentBlocks('forest', w.id);
          this.timberQueue = this.interactiveBlocks
            .filter((b) => b.kind === 'oak_log')
            .sort((a, b) => a.y - b.y)
            .map((b) => b.id);
        } else {
          this.timberQueue = trunkIds;
        }
        this.timberTickAccum = 0;
        this.statusMessage = 'Timber Strike initiated — felling trunk bottom-to-top.';
        break;
      }

      // 24 Impact Sword
      case 'seismic_impact': {
        for (const t of this.getLivingTargets()) {
          this.damageTarget(t, 7, 0.38, 'CRIT');
        }
        this.spawnRing(this.caster.x, this.caster.z, 0.7, 0.25, fxHex, 24);
        this.statusMessage = `Seismic Impact unleashed (${this.streak}-kill streak).`;
        break;
      }

      // 25 Monarch Crown
      case 'royal_decree': {
        this.caster.absorptionHp = 4;
        this.applyEffect('regeneration', 'Royal Sovereign', 200, fxHex);
        this.caster.auraHex = fxHex;
        this.spawnRing(this.caster.x, this.caster.z, 0.8, 0.15, fxHex, 30);
        this.spawnBurstParticles('TOTEM', this.caster.x, 1.8, this.caster.z, 24, 0.18);
        this.statusMessage = 'Royal Decree — sovereign crown aura & +2 absorption hearts.';
        break;
      }

      // 26 Fortune Blade
      case 'gilded_harvest': {
        if (nearest) {
          this.damageTarget(nearest.target, 5, 0.22, 'TOTEM');
          this.spawnRing(nearest.target.x, nearest.target.z, 0.5, 0.16, fxHex, 22);
          this.statusMessage = `Gilded Harvest struck ${nearest.target.label} for 5 HP (Fortune III active).`;
        }
        break;
      }

      // 27 Flame Blade
      case 'inferno_slash': {
        for (const t of this.getLivingTargets()) {
          this.damageTarget(t, 5, 0.24, 'FLAME');
          t.fireTicks = 80;
        }
        this.spawnRing(this.caster.x, this.caster.z, 0.7, 0.2, fxHex, 20);
        this.statusMessage = 'Inferno Slash ignited targets for 4 seconds.';
        break;
      }

      // 28 Bloom Blade
      case 'petal_sanctuary': {
        this.caster.healthHp = Math.min(this.caster.maxHealthHp, this.caster.healthHp + 4);
        if (nearest) {
          this.damageTarget(nearest.target, 4, 0.2, 'CHERRY_PETAL');
        }
        this.spawnRing(this.caster.x, this.caster.z, 0.7, 0.16, fxHex, 28);
        this.spawnBurstParticles('CHERRY_PETAL', this.caster.x, 1.3, this.caster.z, 28, 0.2);
        this.statusMessage = 'Petal Sanctuary bloomed — healed 2 hearts & dispersed blossoms.';
        break;
      }

      // 29 Ancient Blade
      case 'presence': {
        this.applyEffect('presence', 'Ancient Presence', 160, fxHex);
        this.caster.auraHex = fxHex;
        this.spawnRing(this.caster.x, this.caster.z, 0.8, 0.18, fxHex, 26);
        this.spawnBurstParticles('SCULK_SOUL', this.caster.x, 1.2, this.caster.z, 24, 0.18);
        this.statusMessage = 'Ancient Presence unlocked (3 kills) — Sculk perception active.';
        break;
      }
      case 'unyielding_darkness': {
        for (const t of this.getLivingTargets()) {
          this.spawnTether(this.caster.x, 1.2, this.caster.z, t.x, 1.1, t.z, fxHex, 18);
          this.damageTarget(t, 7, 0.3, 'SCULK_SOUL');
        }
        this.applyEffect('darkness_surge', 'Unyielding Darkness', 200, fxHex);
        this.statusMessage = 'Unyielding Darkness (5 kills) unleashed sonic Sculk surge.';
        break;
      }

      // 30 Dragonrend
      case 'ender_cleave': {
        if (nearest) {
          this.spawnTether(this.caster.x, 1.2, this.caster.z, nearest.target.x, 1.2, nearest.target.z, fxHex, 14);
          this.damageTarget(nearest.target, 7, 0.34, 'DRAGON_BREATH');
          this.statusMessage = `Ender Cleave pierced ${nearest.target.label} for 7 HP.`;
        }
        break;
      }
      case 'draconic_descent': {
        this.caster.vy = 0.56;
        this.caster.vx = 0.34;
        this.caster.fallProtectionTicks = 120;
        for (const t of this.getLivingTargets()) {
          this.damageTarget(t, 6, 0.28, 'DRAGON_BREATH');
        }
        this.spawnRing(2.0, 0, 0.9, 0.22, fxHex, 26);
        this.statusMessage = 'Draconic Descent blanketed arena in Ender mist.';
        break;
      }

      // 31 Tidebreaker
      case 'stormcall': {
        // Center on mean living targets within max 30b cast radius
        const living = this.getLivingTargets();
        const cx =
          living.length > 0
            ? living.reduce((acc, t) => acc + t.x, 0) / living.length
            : 2.2;
        const cz =
          living.length > 0
            ? living.reduce((acc, t) => acc + t.z, 0) / living.length
            : 0;
        this.caster.tridentRaiseTicks = 18;
        this.stormcall = {
          active: true,
          x: cx,
          z: cz,
          radius: 6,
          remainingTicks: 200, // 10s
          pulsesFired: 0,
          totalPulses: 20,
        };
        this.fireStormcallPulse();
        this.statusMessage = 'Stormcall summoned (10s · 20 pulses · targets 2 highest-HP foes/pulse).';
        break;
      }
      case 'rising_tide': {
        this.caster.tridentRaiseTicks = 16;
        if (this.caster.pitchDeg <= -30) {
          // Upward launch + landing shockwave
          this.caster.vy = 0.66;
          this.caster.fallProtectionTicks = 100;
          this.risingTideAirbornePending = true;
          this.emitAudio('WATER_SPLASH', 0.9, 1.1);
          this.spawnBurstParticles('SPLASH', this.caster.x, 1.0, this.caster.z, 26, 0.22);
          this.statusMessage = `Rising Tide (Pitch ${this.caster.pitchDeg}° <= -30°): Upward launch — landing shockwave armed.`;
        } else {
          // Forward advancing water wall + pull
          this.waves.push({
            id: this.nextId++,
            x: this.caster.x + 0.6,
            y: 0.7,
            z: this.caster.z,
            prevX: this.caster.x + 0.6,
            prevZ: this.caster.z,
            vx: 0.34,
            vz: 0,
            width: 3.4,
            ageTicks: 0,
            maxAgeTicks: 26,
          });
          this.emitAudio('WATER_SPLASH', 0.95, 0.92);
          this.statusMessage = `Rising Tide (Pitch ${this.caster.pitchDeg}° > -30°): Advancing water wall launched.`;
        }
        break;
      }

      // 32 Wither Symbiote
      case 'symbiote_infection': {
        this.caster.symbioteArmedTicks = 200; // 10s armed
        this.applyEffect('symbiote_armed', 'Symbiote Armed', 200, fxHex);
        // If already adjacent, strike immediately for showcase responsiveness OR arm for Left Click
        if (nearest && nearest.distBlocks <= 4.5) {
          this.caster.symbioteArmedTicks = 0;
          this.damageTarget(nearest.target, 2, 0.18, 'SOUL_FIRE');
          nearest.target.infectedTicks = 160; // 8s
          this.statusMessage = `Symbiote hit ${nearest.target.label} (2 HP · 8s infection). Press F again for early detonation.`;
        } else {
          this.statusMessage = 'Symbiote Infection armed for 10s — Strike (Left Click) target to infect.';
        }
        break;
      }
      case 'symbiote_rampage': {
        this.caster.symbioteRampageTicks = 400; // 20s
        this.caster.maxHealthHp = 26; // +3 max hearts (+6 HP)
        this.caster.healthHp = Math.min(26, this.caster.healthHp + 6); // +3 instant hearts
        this.caster.auraHex = fxHex;
        this.applyEffect('rampage', 'Symbiote Rampage · Speed II', 400, fxHex);
        this.spawnRing(this.caster.x, this.caster.z, 0.8, 0.16, fxHex, 26);
        this.spawnBurstParticles('SOUL_FIRE', this.caster.x, 1.1, this.caster.z, 26, 0.2);
        this.statusMessage = 'Symbiote Rampage (20s): +3 max hearts, +3 instant heal, 1 HP lifesteal, Speed II.';
        break;
      }

      // 33 Omen
      case 'bad_omen_mark': {
        if (nearest) {
          nearest.target.omenMarkedTicks = 160; // 8s
          this.spawnRing(nearest.target.x, nearest.target.z, 1.0, 0.04, fxHex, 30);
          this.spawnBurstParticles('EMERALD_OMEN', nearest.target.x, 1.2, nearest.target.z, 20, 0.16);
          this.statusMessage = `Ominous Mark branded ${nearest.target.label} (+25% damage vulnerability for 8s).`;
        }
        break;
      }
      case 'ominous_execution': {
        const marked =
          this.targets.find((t) => t.omenMarkedTicks > 0 && t.healthHp > 0) ??
          nearest?.target;
        if (marked) {
          const bonus = marked.omenMarkedTicks > 0 ? 10 : 8;
          marked.omenMarkedTicks = 0;
          this.spawnBolt(marked.x, marked.z, fxHex, 8);
          this.damageTarget(marked, bonus, 0.38, 'EMERALD_OMEN');
          this.statusMessage = `Ominous Execution detonated ${marked.label} for ${bonus} HP.`;
        }
        break;
      }
    }

    this.markDirty();
  }

  private detonateSymbioteTarget(target: WeaponsTargetEntity, early: boolean): void {
    target.infectedTicks = 0;
    this.damageTarget(target, 8, 0.32, 'SQUID_INK');
    this.spawnBurstParticles('SOUL_FIRE', target.x, 1.1, target.z, 22, 0.22);
    this.spawnBurstParticles('SMOKE', target.x, 1.2, target.z, 16, 0.16);
    this.spawnRing(target.x, target.z, 0.5, 0.22, '#43E88D', 20);
    this.emitAudio('GENERIC_EXPLODE', 0.9, 0.92);
    this.emitAudio('WITHER_AMBIENT', 0.75, 1.0);
    this.statusMessage = `${early ? 'Early Symbiote Detonation' : 'Symbiote Detonation'} on ${target.label}: 8 HP + Weakness I (10s).`;
    this.markDirty();
  }

  private fireStormcallPulse(): void {
    const sc = this.stormcall;
    if (!sc.active) return;

    sc.pulsesFired += 1;
    // Perimeter & overhead cloud ring
    this.spawnRing(sc.x, sc.z, Math.min(4.2, sc.radius * 0.65), 0.02, '#42A8FF', 14);
    for (let i = 0; i < 6; i++) {
      const a = this.rng() * Math.PI * 2;
      const r = this.rng() * 3.4;
      this.spawnParticle({
        kind: 'CLOUD',
        x: sc.x + Math.cos(a) * r,
        y: 3.4 + this.rng() * 0.5,
        z: sc.z + Math.sin(a) * r,
        vx: (this.rng() - 0.5) * 0.03,
        vy: -0.02,
        vz: (this.rng() - 0.5) * 0.03,
        r: 0.78,
        g: 0.88,
        b: 0.96,
        size: 1.9,
        maxAgeTicks: 14,
        gravity: 0,
        drag: 0.95,
      });
    }

    // Strike the 2 targets with the HIGHEST current HP within radius!
    const candidates = this.getLivingTargets()
      .filter((t) => Math.hypot(t.x - sc.x, t.z - sc.z) * 1.4 <= sc.radius)
      .sort((a, b) => b.healthHp - a.healthHp)
      .slice(0, 2);

    for (const t of candidates) {
      this.spawnBolt(t.x, t.z, '#5CC9FF', 6.5);
      this.damageTarget(t, 3, 0.08, 'SPLASH');
    }

    if (candidates.length > 0) {
      this.emitAudio('TRIDENT_THUNDER', 0.65, 1.15);
    }
  }

  public advanceFrame(deltaSec: number): number {
    if (this.paused) {
      return this.accumulatorSec / WEAPONS_TICK_SEC;
    }

    const clamped = Math.min(0.2, Math.max(0, deltaSec));
    this.accumulatorSec += clamped;

    let substeps = 0;
    while (this.accumulatorSec >= WEAPONS_TICK_SEC && substeps < 8) {
      this.stepSingleTick();
      this.accumulatorSec -= WEAPONS_TICK_SEC;
      substeps += 1;
    }
    if (substeps >= 8) {
      this.accumulatorSec = 0;
    }

    if (this.snapshotDirty || this.tick % 4 === 0) {
      this.snapshotDirty = false;
      const snap = this.getSnapshot();
      this.snapshotListeners.forEach((cb) => cb(snap));
    }

    return this.accumulatorSec / WEAPONS_TICK_SEC;
  }

  public stepSingleTick(): void {
    this.tick += 1;

    // 1. Cooldowns
    for (const [k, v] of this.cooldowns.entries()) {
      if (v <= 1) {
        this.cooldowns.delete(k);
        this.snapshotDirty = true;
      } else {
        this.cooldowns.set(k, v - 1);
      }
    }

    // 2. Caster kinematics & timers
    const c = this.caster;
    c.prevX = c.x;
    c.prevY = c.y;
    c.prevZ = c.z;

    if (c.swingTicks > 0) c.swingTicks -= 1;
    if (c.blockingTicks > 0) c.blockingTicks -= 1;
    if (c.bowDrawTicks > 0) c.bowDrawTicks -= 1;
    if (c.tridentRaiseTicks > 0) c.tridentRaiseTicks -= 1;
    if (c.hurtFlashTicks > 0) c.hurtFlashTicks -= 1;
    if (c.invisibleTicks > 0) c.invisibleTicks -= 1;
    if (c.fallProtectionTicks > 0) c.fallProtectionTicks -= 1;
    if (c.fireAuraTicks > 0) c.fireAuraTicks -= 1;
    if (c.symbioteArmedTicks > 0) c.symbioteArmedTicks -= 1;
    if (c.hasteMineModeTicks > 0) c.hasteMineModeTicks -= 1;
    if (c.smelterActiveTicks > 0) c.smelterActiveTicks -= 1;

    // Symbiote Rampage timer & Crash penalty
    if (c.symbioteRampageTicks > 0) {
      c.symbioteRampageTicks -= 1;
      if (this.tick % 20 === 0 && c.hunger > 4) {
        c.hunger = Math.max(4, c.hunger - 0.5);
      }
      if (c.symbioteRampageTicks === 0) {
        // Rampage ended -> Crash penalty!
        c.maxHealthHp = 16; // health reduction (-2 hearts penalty)
        c.healthHp = Math.min(c.healthHp, 16);
        c.symbioteCrashTicks = 300; // 15s Weakness I
        c.auraHex = '#662630';
        this.applyEffect('weakness_crash', 'Crash · Weakness I', 300, '#8A3A48');
        this.applyEffect('wither_crash', 'Wither I', 100, '#2C3130');
        this.emitAudio('HEARTBEAT_CRASH', 0.95, 0.85);
        this.statusMessage =
          'Rampage Crash Penalty: bonus hearts removed, Max HP reduced, Weakness I (15s) & Wither I (5s).';
        this.snapshotDirty = true;
      }
    }

    if (c.symbioteCrashTicks > 0) {
      c.symbioteCrashTicks -= 1;
      if (c.symbioteCrashTicks > 200 && this.tick % 20 === 0) {
        c.hurtFlashTicks = 4;
      }
      if (c.symbioteCrashTicks === 0) {
        c.maxHealthHp = 20;
        c.healthHp = Math.min(20, c.healthHp + 4);
      }
    }

    // Active effects countdown
    c.effects = c.effects.filter((e) => {
      e.remainingTicks -= 1;
      return e.remainingTicks > 0;
    });
    if (c.effects.length === 0 && c.symbioteCrashTicks === 0) {
      c.auraHex = null;
    }

    // Gentle caster drift back toward combat position (-2.4, 0) unless airborne
    if (c.y <= 0.01 && Math.abs(c.vx) < 0.04 && Math.abs(c.vz) < 0.04) {
      c.x += (-2.4 - c.x) * 0.045;
      c.z += (0 - c.z) * 0.045;
    }

    const wasAirborne = c.y > 0.05;
    if (c.y > 0 || c.vy > 0) {
      c.vy -= 0.08;
    }
    c.x = THREE.MathUtils.clamp(c.x + c.vx, -4.8, 4.8);
    c.y += c.vy;
    c.z = THREE.MathUtils.clamp(c.z + c.vz, -4.0, 4.0);

    if (c.y <= 0) {
      c.y = 0;
      c.vy = 0;
      c.vx *= 0.72;
      c.vz *= 0.72;

      if (wasAirborne && this.risingTideAirbornePending) {
        this.risingTideAirbornePending = false;
        this.emitAudio('WATER_SPLASH', 1.0, 0.8);
        this.spawnRing(c.x, c.z, 0.7, 0.34, '#36B8FF', 22);
        this.spawnBurstParticles('SPLASH', c.x, 0.4, c.z, 34, 0.28);
        for (const t of this.getLivingTargets()) {
          if (Math.hypot(t.x - c.x, t.z - c.z) * 1.4 <= 10) {
            this.damageTarget(t, 5, 0.36, 'SPLASH');
            t.vy = 0.28;
          }
        }
        this.statusMessage = 'Rising Tide landing shockwave impacted nearby targets.';
        this.snapshotDirty = true;
      }
    } else {
      c.vx *= 0.92;
      c.vz *= 0.92;
    }

    // 3. Targets simulation
    for (const t of this.targets) {
      t.prevX = t.x;
      t.prevY = t.y;
      t.prevZ = t.z;

      if (t.respawnTicks > 0) {
        t.respawnTicks -= 1;
        if (t.respawnTicks === 0) {
          t.healthHp = t.startingHp;
          t.x = t.baseX;
          t.z = t.baseZ;
          t.prevX = t.x;
          t.prevZ = t.z;
          t.vx = 0;
          t.vy = 0;
          t.vz = 0;
          t.infectedTicks = 0;
          t.cobwebTicks = 0;
          t.frozenTicks = 0;
          t.fireTicks = 0;
          t.omenMarkedTicks = 0;
          this.snapshotDirty = true;
        }
        continue;
      }

      if (t.hurtFlashTicks > 0) t.hurtFlashTicks -= 1;
      if (t.cobwebTicks > 0) {
        t.cobwebTicks -= 1;
        t.vx *= 0.25;
        t.vz *= 0.25;
      }
      if (t.frozenTicks > 0) {
        t.frozenTicks -= 1;
        t.vx *= 0.4;
        t.vz *= 0.4;
      }
      if (t.fireTicks > 0) {
        t.fireTicks -= 1;
        if (this.tick % 12 === 0) {
          this.spawnParticle({
            kind: 'FLAME',
            x: t.x + (this.rng() - 0.5) * 0.4,
            y: t.y + 0.8 + this.rng() * 0.6,
            z: t.z + (this.rng() - 0.5) * 0.4,
            vx: 0,
            vy: 0.04,
            vz: 0,
            r: 0.98,
            g: 0.54,
            b: 0.14,
            size: 1.1,
            maxAgeTicks: 10,
            gravity: -0.002,
            drag: 0.95,
          });
        }
      }
      if (t.infectedTicks > 0) {
        t.infectedTicks -= 1;
        if (this.tick % 5 === 0) {
          this.spawnParticle({
            kind: 'SOUL_FIRE',
            x: t.x + (this.rng() - 0.5) * 0.4,
            y: t.y + 0.9 + this.rng() * 0.6,
            z: t.z + (this.rng() - 0.5) * 0.4,
            vx: 0,
            vy: 0.03,
            vz: 0,
            r: 0.24,
            g: 0.92,
            b: 0.55,
            size: 1.0,
            maxAgeTicks: 10,
            gravity: 0,
            drag: 0.95,
          });
        }
        if (t.infectedTicks === 0) {
          this.detonateSymbioteTarget(t, false);
        }
      }
      if (t.omenMarkedTicks > 0) t.omenMarkedTicks -= 1;

      if (t.levitationTicks > 0) {
        t.levitationTicks -= 1;
        t.vy = 0.045;
      } else if (t.y > 0 || t.vy > 0) {
        t.vy -= 0.08;
      }

      t.x = THREE.MathUtils.clamp(t.x + t.vx, -5.2, 8.2);
      t.y += t.vy;
      t.z = THREE.MathUtils.clamp(t.z + t.vz, -4.4, 4.4);

      if (t.y <= 0) {
        t.y = 0;
        t.vy = 0;
        t.vx *= 0.66;
        t.vz *= 0.66;
        // Gently settle back toward base spot if no cobweb/snare
        if (t.cobwebTicks === 0 && Math.abs(t.vx) < 0.02) {
          t.x += (t.baseX - t.x) * 0.035;
          t.z += (t.baseZ - t.z) * 0.035;
        }
      } else {
        t.vx *= 0.91;
        t.vz *= 0.91;
      }
    }

    // 4. Stormcall 10s (200 ticks), 20 pulses @ every 10 ticks
    if (this.stormcall.active) {
      this.stormcall.remainingTicks -= 1;
      if (
        this.stormcall.remainingTicks > 0 &&
        (200 - this.stormcall.remainingTicks) % 10 === 0 &&
        this.stormcall.pulsesFired < this.stormcall.totalPulses
      ) {
        this.fireStormcallPulse();
      }
      if (this.stormcall.remainingTicks <= 0) {
        this.stormcall.active = false;
        this.snapshotDirty = true;
      }
    }

    // 5. Rising Tide advancing water wave
    const survivingWaves: WeaponsWaterWave[] = [];
    for (const wv of this.waves) {
      wv.ageTicks += 1;
      if (wv.ageTicks > wv.maxAgeTicks) continue;
      wv.prevX = wv.x;
      wv.prevZ = wv.z;
      wv.x += wv.vx;
      wv.z += wv.vz;

      for (const t of this.getLivingTargets()) {
        if (Math.abs(t.x - wv.x) < 0.7 && Math.abs(t.z - wv.z) < wv.width * 0.65) {
          t.vx = wv.vx * 0.92;
          if (wv.ageTicks % 5 === 0) {
            this.damageTarget(t, 5, 0.14, 'SPLASH');
          }
        }
      }

      if (wv.ageTicks % 2 === 0) {
        this.spawnParticle({
          kind: 'SPLASH',
          x: wv.x,
          y: 0.7,
          z: wv.z + (this.rng() - 0.5) * wv.width,
          vx: -0.04,
          vy: 0.08,
          vz: 0,
          r: 0.35,
          g: 0.75,
          b: 1.0,
          size: 1.4,
          maxAgeTicks: 12,
          gravity: 0.015,
          drag: 0.94,
        });
      }
      survivingWaves.push(wv);
    }
    this.waves = survivingWaves;

    // 6. Timber tree bottom-to-top collapse queue
    if (this.timberQueue.length > 0) {
      this.timberTickAccum += 1;
      if (this.timberTickAccum >= 3) {
        this.timberTickAccum = 0;
        const nextLogId = this.timberQueue.shift();
        const block = this.interactiveBlocks.find((b) => b.id === nextLogId);
        if (block && !block.broken) {
          block.broken = true;
          block.respawnTicks = 70;
          this.emitAudio('WOOD_BREAK', 0.85, 1.0);
          for (let d = 0; d < 2; d++) {
            this.spawnDebris(
              'oak_log',
              block.x,
              block.y,
              block.z,
              (this.rng() - 0.5) * 0.14,
              0.15,
              (this.rng() - 0.5) * 0.14,
              32,
            );
          }
          // When last trunk falls, shed canopy leaves
          if (this.timberQueue.length === 0) {
            for (const b of this.interactiveBlocks) {
              if (b.kind === 'oak_leaves' && !b.broken) {
                b.broken = true;
                b.respawnTicks = 70;
                this.spawnDebris('oak_leaves', b.x, b.y, b.z, (this.rng() - 0.5) * 0.12, 0.08, (this.rng() - 0.5) * 0.12, 26);
              }
            }
          }
        }
      }
    }

    // 7. Interactive block respawn
    for (const b of this.interactiveBlocks) {
      if (b.broken && b.respawnTicks > 0) {
        b.respawnTicks -= 1;
        if (b.respawnTicks === 0) {
          b.broken = false;
        }
      }
    }

    // 8. Particle, debris, rings, bolts, tethers
    this.particles = this.particles.filter((p) => {
      p.ageTicks += 1;
      if (p.ageTicks > p.maxAgeTicks) return false;
      p.prevX = p.x;
      p.prevY = p.y;
      p.prevZ = p.z;
      p.vy -= p.gravity;
      p.vx *= p.drag;
      p.vy *= p.drag;
      p.vz *= p.drag;
      p.x += p.vx;
      p.y = Math.max(0.04, p.y + p.vy);
      p.z += p.vz;
      return true;
    });

    this.debris = this.debris.filter((d) => {
      d.ageTicks += 1;
      if (d.ageTicks > d.maxAgeTicks) return false;
      d.prevX = d.x;
      d.prevY = d.y;
      d.prevZ = d.z;
      d.vy -= 0.036;
      d.x += d.vx;
      d.y += d.vy;
      d.z += d.vz;
      if (d.y < 0.14) {
        d.y = 0.14;
        d.vy = Math.abs(d.vy) * 0.3;
        d.vx *= 0.72;
        d.vz *= 0.72;
      }
      d.rotX += 0.22;
      d.rotY += 0.18;
      d.rotZ += 0.14;
      return true;
    });

    this.rings = this.rings.filter((r) => {
      r.ageTicks += 1;
      if (r.ageTicks > r.maxAgeTicks) return false;
      r.radius += r.expandPerTick;
      return true;
    });

    this.bolts = this.bolts.filter((b) => {
      b.ageTicks += 1;
      return b.ageTicks <= b.maxAgeTicks;
    });

    this.tethers = this.tethers.filter((t) => {
      t.ageTicks += 1;
      return t.ageTicks <= t.maxAgeTicks;
    });
  }

  private markDirty(): void {
    this.snapshotDirty = true;
  }

  public getSnapshot(): WeaponsHudSnapshot {
    const cooldownsRemainingTicks: Record<string, number> = {};
    const cooldownTotalsTicks: Record<string, number> = {};
    for (const a of this.activeWeapon.abilities) {
      cooldownsRemainingTicks[a.id] = this.cooldowns.get(a.id) ?? 0;
      cooldownTotalsTicks[a.id] =
        this.cooldownTotals.get(a.id) ?? Math.round(a.cooldownSec * WEAPONS_TPS);
    }

    return {
      tick: this.tick,
      weaponId: this.activeWeapon.id,
      previewMode: this.previewMode,
      targetMode: this.targetMode,
      kills: this.kills,
      streak: this.streak,
      caster: {
        ...this.caster,
        effects: this.caster.effects.map((e) => ({ ...e })),
      },
      targets: this.targets.map((t) => ({ ...t })),
      cooldownsRemainingTicks,
      cooldownTotalsTicks,
      statusMessage: this.statusMessage,
      stormcallActive: this.stormcall.active,
      stormcallPulses: this.stormcall.pulsesFired,
      lastDamageDealtHp: this.lastDamageDealtHp,
    };
  }
}
