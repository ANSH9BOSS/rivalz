import type { CorruptionChoreographyKind } from '../../../data/corruptionRegistry';
import {
  CORRUPTION_POWERS_V7,
  type PowerDemoCategory,
} from '../../../data/corruptionPowersV7';
import { minecraftAbilitySoundSynth } from '../../abilities/MinecraftSoundSynth';
import type {
  CharacterFireKind,
  CharacterHudState,
  CharacterVisualPose,
  HeldItemKind,
} from './MinecraftCharacterRig';

export const V7_TICK_SEC = 1 / 20; // Strict 20 TPS (50ms)

export type SimProjectileKind =
  | 'egg'
  | 'shulker_bullet'
  | 'wind_charge'
  | 'arrow'
  | 'trident';

export interface SimProjectile {
  id: number;
  kind: SimProjectileKind;
  x: number;
  y: number;
  z: number;
  prevX: number;
  prevY: number;
  prevZ: number;
  vx: number;
  vy: number;
  vz: number;
  ageTicks: number;
  maxAgeTicks: number;
}

export interface SimVfxParticle {
  id: number;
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
}

export interface SimEntityState {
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
  walkPhase: number;
  prevWalkPhase: number;
  walkSpeed: number;
  swingTicks: number;
  hurtFlashTicks: number;
  crouching: boolean;
  blockingShield: boolean;
  shieldStunned: boolean;
  hasHelmet: boolean;
  hasArmor: boolean;
  opacity: number;
  glowing: boolean;
  fireKind: CharacterFireKind;
  heldItem: HeldItemKind;
  hp: number;
  maxHp: number;
  absorptionHp: number;
  armorPct: number;
  statusTag: string;
  tagColor: string;
}

export interface SimArenaHazards {
  enderBorderScale: number; // 0..1
  shadowCageScale: number; // 0..1
  lavaRadius: number; // 0..1.95 world units
  lavaTempDeg: number; // 0..520
  lavaBluePhase: boolean;
  tornadoStrength: number; // 0..1
  tornadoX: number;
  oceanWaveRadius: number; // 0..1.9
  waterPoolActive: boolean;
  sunBeamActive: boolean;
  trapItemActive: boolean;
  trapItemX: number;
  clownGuiProjection: number; // 0..1
  darknessBar: number; // 0..20
  heatShimmer: number; // 0..1
}

export interface SimulationUiSnapshot {
  corruptionId: CorruptionChoreographyKind;
  category: PowerDemoCategory;
  tick: number;
  durationTicks: number;
  finished: boolean;
  phaseText: string;
  metricBadge: string;
}

function makeDefaultEntity(role: 'caster' | 'target'): SimEntityState {
  const x = role === 'caster' ? -1.12 : 1.12;
  return {
    x,
    y: 0,
    z: 0,
    prevX: x,
    prevY: 0,
    prevZ: 0,
    vx: 0,
    vy: 0,
    vz: 0,
    yaw: role === 'caster' ? Math.PI * 0.5 : -Math.PI * 0.5,
    walkPhase: 0,
    prevWalkPhase: 0,
    walkSpeed: 0,
    swingTicks: 0,
    hurtFlashTicks: 0,
    crouching: false,
    blockingShield: false,
    shieldStunned: false,
    hasHelmet: true,
    hasArmor: true,
    opacity: 1,
    glowing: false,
    fireKind: 'none',
    heldItem: role === 'caster' ? 'sword' : 'none',
    hp: 20,
    maxHp: 20,
    absorptionHp: 0,
    armorPct: 100,
    statusTag: role === 'caster' ? 'CASTER' : 'TARGET',
    tagColor: '#E2E8F0',
  };
}

function makeDefaultHazards(): SimArenaHazards {
  return {
    enderBorderScale: 0,
    shadowCageScale: 0,
    lavaRadius: 0,
    lavaTempDeg: 0,
    lavaBluePhase: false,
    tornadoStrength: 0,
    tornadoX: 0.9,
    oceanWaveRadius: 0,
    waterPoolActive: false,
    sunBeamActive: false,
    trapItemActive: false,
    trapItemX: -0.15,
    clownGuiProjection: 0,
    darknessBar: 0,
    heatShimmer: 0,
  };
}

function createPrng(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export class CorruptionAbilitySimulationEngine {
  public corruptionId: CorruptionChoreographyKind = 'ender';
  public category: PowerDemoCategory = 'active';
  public tick = 0;
  public durationTicks = 120;
  public finished = false;
  public phaseText = 'Ready';
  public metricBadge = '20 TPS';

  public caster: SimEntityState = makeDefaultEntity('caster');
  public target: SimEntityState = makeDefaultEntity('target');
  public hazards: SimArenaHazards = makeDefaultHazards();
  public projectiles: SimProjectile[] = [];
  public particles: SimVfxParticle[] = [];

  private accumulatorSec = 0;
  private nextId = 1;
  private rng = createPrng(2026);
  private audioEnabled = false;

  public setAudioEnabled(enabled: boolean): void {
    this.audioEnabled = enabled;
  }

  public start(
    corruptionId: CorruptionChoreographyKind,
    category: PowerDemoCategory,
    playSound = false,
  ): void {
    this.corruptionId = corruptionId;
    this.category = category;
    this.audioEnabled = playSound;
    this.tick = 0;
    this.accumulatorSec = 0;
    this.finished = false;
    this.rng = createPrng(
      corruptionId.charCodeAt(0) * 131 + category.charCodeAt(0) * 37,
    );
    this.caster = makeDefaultEntity('caster');
    this.target = makeDefaultEntity('target');
    this.hazards = makeDefaultHazards();
    this.projectiles = [];
    this.particles = [];

    const spec = CORRUPTION_POWERS_V7[corruptionId];
    this.durationTicks =
      category === 'active'
        ? spec.active.simulationTicks
        : category === 'passive'
          ? spec.passive.simulationTicks
          : category === 'negative1'
            ? spec.negative1.simulationTicks
            : spec.negative2.simulationTicks;

    this.prepareInitialScenario();
  }

  private emitSound(
    sound:
      | 'ENTITY_BREEZE_DEFLECT'
      | 'BLOCK_ANVIL_LAND'
      | 'ITEM_TRIDENT_THUNDER'
      | 'ENTITY_GENERIC_EXPLODE'
      | 'NOTE_BLOCK_HAT'
      | 'PLAYER_LEVELUP'
      | 'MACE_SMASH'
      | 'SPEAR_LUNGE',
    vol = 0.75,
    pitch = 1.0,
  ): void {
    if (!this.audioEnabled) return;
    minecraftAbilitySoundSynth.playCue({ sound, volume: vol, pitch, tick: this.tick });
  }

  private spawnParticles(
    count: number,
    x: number,
    y: number,
    z: number,
    spread: number,
    r: number,
    g: number,
    b: number,
    vyBase = 0.04,
    size = 1.0,
    maxAge = 16,
  ): void {
    for (let i = 0; i < count; i++) {
      if (this.particles.length >= 260) this.particles.shift();
      this.particles.push({
        id: this.nextId++,
        x: x + (this.rng() - 0.5) * spread,
        y: y + this.rng() * spread * 0.65,
        z: z + (this.rng() - 0.5) * spread,
        prevX: x,
        prevY: y,
        prevZ: z,
        vx: (this.rng() - 0.5) * 0.06,
        vy: vyBase + this.rng() * 0.05,
        vz: (this.rng() - 0.5) * 0.06,
        r,
        g,
        b,
        size,
        ageTicks: 0,
        maxAgeTicks: maxAge,
      });
    }
  }

  private spawnProjectile(
    kind: SimProjectileKind,
    x: number,
    y: number,
    z: number,
    vx: number,
    vy: number,
    vz: number,
    maxAge = 28,
  ): void {
    this.projectiles.push({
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
      ageTicks: 0,
      maxAgeTicks: maxAge,
    });
  }

  private prepareInitialScenario(): void {
    this.phaseText = `Preparing ${this.category.toUpperCase()}`;
    this.metricBadge = '20 TPS';

    if (this.corruptionId === 'darkness' && this.category === 'negative2') {
      this.caster.hasHelmet = false;
      this.caster.statusTag = 'NO HELMET';
      this.caster.tagColor = '#F97316';
      this.hazards.sunBeamActive = true;
    } else if (this.corruptionId === 'darkness' && this.category === 'negative1') {
      this.caster.heldItem = 'totem';
      this.caster.hp = 4;
      this.caster.statusTag = 'TOTEM HELD';
      this.caster.tagColor = '#FACC15';
    } else if (this.corruptionId === 'ocean') {
      this.caster.heldItem = 'trident';
      if (this.category === 'passive') {
        this.target.blockingShield = true;
      }
      if (this.category === 'negative2') {
        this.caster.fireKind = 'fire';
      }
    } else if (this.corruptionId === 'fire' && this.category === 'negative2') {
      this.hazards.waterPoolActive = true;
    } else if (this.corruptionId === 'fire' && this.category === 'negative1') {
      this.caster.blockingShield = true;
    } else if (this.corruptionId === 'invin') {
      if (this.category === 'active') {
        this.target.blockingShield = true;
        this.target.armorPct = 100;
      } else if (this.category === 'passive') {
        this.caster.armorPct = 42;
        this.caster.heldItem = 'iron_ingot';
      } else if (this.category === 'negative1') {
        this.caster.blockingShield = true;
      }
    } else if (this.corruptionId === 'health') {
      if (this.category === 'active') {
        this.caster.hp = 10;
        this.caster.armorPct = 40;
      } else if (this.category === 'passive') {
        this.target.absorptionHp = 6;
      } else if (this.category === 'negative1') {
        this.caster.hp = 12; // 6 hearts < 7 hearts
      } else if (this.category === 'negative2') {
        this.caster.hp = 6; // 3 hearts < 4 hearts
      }
    } else if (this.corruptionId === 'velocity' && this.category === 'negative2') {
      this.caster.hp = 8; // 4 hearts < 5 hearts
    } else if (this.corruptionId === 'clown' && this.category === 'passive') {
      this.caster.heldItem = 'egg';
      this.target.absorptionHp = 4;
    } else if (this.corruptionId === 'breeze' && this.category === 'active') {
      this.caster.heldItem = 'wind_charge';
    } else if (this.corruptionId === 'ender' && this.category === 'passive') {
      this.caster.heldItem = 'golden_apple';
    }
  }

  public advanceFrame(deltaSec: number): number {
    if (this.finished) return 0;
    const clamped = Math.min(0.15, Math.max(0, deltaSec));
    this.accumulatorSec += clamped;
    let substeps = 0;
    while (this.accumulatorSec >= V7_TICK_SEC && substeps < 6 && !this.finished) {
      this.stepSingleTick();
      this.accumulatorSec -= V7_TICK_SEC;
      substeps++;
    }
    if (substeps >= 6) this.accumulatorSec = 0;
    return this.accumulatorSec / V7_TICK_SEC;
  }

  public stepSingleTick(): void {
    if (this.finished) return;
    this.tick += 1;

    this.savePrev(this.caster);
    this.savePrev(this.target);

    if (this.caster.swingTicks > 0) this.caster.swingTicks -= 1;
    if (this.caster.hurtFlashTicks > 0) this.caster.hurtFlashTicks -= 1;
    if (this.target.swingTicks > 0) this.target.swingTicks -= 1;
    if (this.target.hurtFlashTicks > 0) this.target.hurtFlashTicks -= 1;

    // Run corruption x category deterministic tick rules
    this.runScenarioTick(this.tick);

    // Step physics
    this.stepBody(this.caster);
    this.stepBody(this.target);
    this.stepProjectiles();
    this.stepParticles();

    if (this.tick >= this.durationTicks) {
      this.finished = true;
    }
  }

  private savePrev(e: SimEntityState): void {
    e.prevX = e.x;
    e.prevY = e.y;
    e.prevZ = e.z;
    e.prevWalkPhase = e.walkPhase;
  }

  private stepBody(e: SimEntityState): void {
    e.x += e.vx;
    e.y += e.vy;
    e.z += e.vz;
    if (e.y > 0 || e.vy > 0) {
      e.vy -= 0.052;
    }
    if (e.y <= 0) {
      e.y = 0;
      e.vy = 0;
      e.vx *= 0.72;
      e.vz *= 0.72;
    } else {
      e.vx *= 0.92;
      e.vz *= 0.92;
    }
    e.x = Math.max(-1.62, Math.min(1.62, e.x));
    e.z = Math.max(-1.25, Math.min(1.25, e.z));
    const horizSpd = Math.hypot(e.x - e.prevX, e.z - e.prevZ);
    e.walkSpeed = Math.min(1.2, horizSpd * 9.5);
    e.walkPhase += horizSpd * 3.8;
  }

  private stepProjectiles(): void {
    const kept: SimProjectile[] = [];
    for (const p of this.projectiles) {
      p.ageTicks += 1;
      if (p.ageTicks > p.maxAgeTicks) continue;
      p.prevX = p.x;
      p.prevY = p.y;
      p.prevZ = p.z;
      p.x += p.vx;
      p.y += p.vy;
      p.z += p.vz;
      kept.push(p);
    }
    this.projectiles = kept;
  }

  private stepParticles(): void {
    const kept: SimVfxParticle[] = [];
    for (const pt of this.particles) {
      pt.ageTicks += 1;
      if (pt.ageTicks > pt.maxAgeTicks) continue;
      pt.prevX = pt.x;
      pt.prevY = pt.y;
      pt.prevZ = pt.z;
      pt.vy -= 0.004;
      pt.x += pt.vx;
      pt.y = Math.max(0.02, pt.y + pt.vy);
      pt.z += pt.vz;
      kept.push(pt);
    }
    this.particles = kept;
  }

  private hitTarget(damageHp: number, knockVx: number, knockVy: number, tag: string, col: string): void {
    this.caster.swingTicks = 7;
    this.target.hurtFlashTicks = 8;
    this.target.vx += knockVx;
    this.target.vy = Math.max(this.target.vy, knockVy);
    this.target.hp = Math.max(2, this.target.hp - damageHp);
    this.target.statusTag = tag;
    this.target.tagColor = col;
    this.emitSound('MACE_SMASH', 0.65, 1.1);
  }

  private runScenarioTick(t: number): void {
    const id = this.corruptionId;
    const cat = this.category;

    // ---------------------------------------------------------
    // 1. CLOWN
    // ---------------------------------------------------------
    if (id === 'clown') {
      if (cat === 'active') {
        // Clown's Bracelet: 10 blocks reach, Shift attack forces enemy GUI open
        if (t <= 22) {
          this.phaseText = "Clown's Bracelet · 10-Block Reach";
          this.metricBadge = '10b Reach · 1:00 CD';
          this.caster.crouching = t > 10;
          this.caster.statusTag = t > 10 ? 'SHIFT CHARGED' : 'BRACELET ACTIVE';
          this.caster.tagColor = '#FF3647';
        }
        if (t === 26) {
          this.caster.swingTicks = 8;
          this.hitTarget(4, 0.14, 0.16, 'FORCED GUI OPEN', '#C718FF');
          this.hazards.clownGuiProjection = 1.0;
          this.emitSound('PLAYER_LEVELUP', 0.75, 0.85);
          this.spawnParticles(22, this.target.x, 0.6, 0, 0.5, 1, 0.21, 0.28, 0.06, 1.15);
        }
        if (t > 26) {
          this.hazards.clownGuiProjection = Math.max(0, 1 - (t - 26) / 72);
          this.caster.crouching = t < 44;
        }
      } else if (cat === 'passive') {
        if (t === 8) {
          this.phaseText = 'Egg Mini Explosion · Charge Attack';
          this.metricBadge = '5s Egg CD · 15s Charge';
          this.caster.swingTicks = 6;
          this.spawnProjectile('egg', this.caster.x + 0.2, 0.62, 0, 0.14, 0.03, 0, 14);
        }
        if (t === 22) {
          this.emitSound('ENTITY_GENERIC_EXPLODE', 0.7, 1.3);
          this.spawnParticles(24, 0.6, 0.4, 0, 0.6, 1, 0.45, 0.2, 0.08, 1.25);
          this.caster.statusTag = 'ATTACK CHARGED 15s';
          this.caster.tagColor = '#FACC15';
          this.caster.heldItem = 'sword';
        }
        if (t === 45) {
          this.phaseText = 'Sneak-Drop Item Trap';
          this.metricBadge = '3♥ True Dmg · 20s CD';
          this.caster.crouching = true;
          this.hazards.trapItemActive = true;
          this.hazards.trapItemX = -0.1;
          this.caster.statusTag = 'TRAP DROPPED';
          this.caster.tagColor = '#C718FF';
        }
        if (t > 55 && t < 84) {
          this.caster.crouching = false;
          this.target.vx = -0.055; // Walks onto trap
        }
        if (t === 84) {
          this.hazards.trapItemActive = false;
          this.target.absorptionHp = 0; // Clears Absorption + 3 hearts true damage
          this.target.hurtFlashTicks = 10;
          this.target.hp = Math.max(2, this.target.hp - 6);
          this.target.statusTag = 'SLOW VI · WITHER II';
          this.target.tagColor = '#FF3647';
          this.emitSound('ENTITY_GENERIC_EXPLODE', 0.8, 0.9);
          this.spawnParticles(26, this.target.x, 0.5, 0, 0.45, 0.78, 0.1, 1, 0.07, 1.3);
        }
      } else {
        // Negative 1: Cant get absorption
        this.phaseText = 'Negative 1: Cannot Gain Absorption';
        this.metricBadge = '-1..-3W Active';
        if (t === 15) {
          this.caster.heldItem = 'golden_apple';
          this.caster.swingTicks = 6;
        }
        if (t === 36) {
          this.caster.absorptionHp = 0;
          this.caster.hurtFlashTicks = 6;
          this.caster.statusTag = 'ABSORPTION BLOCKED';
          this.caster.tagColor = '#EF4444';
          this.emitSound('NOTE_BLOCK_HAT', 0.8, 0.6);
          this.spawnParticles(14, this.caster.x, 0.6, 0, 0.35, 0.94, 0.26, 0.26, 0.04, 1.0);
        }
      }
    }

    // ---------------------------------------------------------
    // 2. DARKNESS
    // ---------------------------------------------------------
    else if (id === 'darkness') {
      if (cat === 'active') {
        // Shadow Cage: 10x10 sphere, Strength I + Speed III, weaken enemies
        this.phaseText = 'Shadow Cage · 10x10 Sphere Trap';
        this.metricBadge = 'STR I · SPD III · 0:30';
        if (t <= 22) {
          this.hazards.shadowCageScale = t / 22;
        } else if (t >= 100) {
          this.hazards.shadowCageScale = Math.max(0, 1 - (t - 100) / 20);
        } else {
          this.hazards.shadowCageScale = 1;
        }
        if (t === 18) {
          this.caster.statusTag = 'STR I · SPEED III';
          this.caster.tagColor = '#BDB7C7';
          this.target.statusTag = 'WEAKENED';
          this.target.tagColor = '#7C3AED';
          this.emitSound('BLOCK_ANVIL_LAND', 0.7, 0.6);
        }
        if (t >= 26 && t <= 42) {
          this.caster.vx = 0.095;
          this.spawnParticles(2, this.caster.x, 0.4, 0, 0.25, 0.45, 0.2, 0.85, 0.03, 0.9);
        }
        if (t === 42 || t === 68) {
          this.hitTarget(4, 0.14, 0.14, 'WEAKENED · TRAPPED', '#8E8899');
          this.spawnParticles(18, this.target.x, 0.5, 0, 0.4, 0.15, 0.12, 0.22, 0.05, 1.2);
        }
      } else if (cat === 'passive') {
        this.phaseText = 'Darkness Bar (20) & Totem Bypass';
        this.metricBadge = `Bar ${this.hazards.darknessBar}/20`;
        if (t === 5) {
          this.caster.opacity = 0.35;
          this.caster.statusTag = 'INVISIBLE PASSIVE';
          this.caster.tagColor = '#8E8899';
          this.target.heldItem = 'totem';
        }
        if (t === 22 || t === 42 || t === 62) {
          this.caster.vx = 0.08;
          this.hazards.darknessBar = Math.min(20, this.hazards.darknessBar + 7);
          this.hitTarget(4, 0.08, 0.12, 'TOTEM BYPASSED', '#EF4444');
          this.spawnParticles(16, this.target.x, 0.5, 0, 0.4, 0.48, 0.22, 0.92, 0.04, 1.1);
        }
        if (t === 76) {
          this.hazards.darknessBar = 20;
          this.caster.opacity = 0.14;
          this.caster.statusTag = 'FULL INVIS · SPD III 4s';
          this.caster.tagColor = '#C4B5FD';
          this.emitSound('PLAYER_LEVELUP', 0.8, 1.35);
          this.spawnParticles(24, this.caster.x, 0.55, 0, 0.45, 0.55, 0.5, 0.65, 0.05, 1.2);
        }
      } else if (cat === 'negative1') {
        this.phaseText = "Negative 1: Totems Don't Work";
        this.metricBadge = 'Totem Disabled';
        if (t === 22) {
          this.target.vx = -0.1;
        }
        if (t === 36) {
          this.target.swingTicks = 8;
          this.caster.hurtFlashTicks = 12;
          this.caster.hp = 2;
          this.caster.heldItem = 'none';
          this.caster.statusTag = 'TOTEM FAILED';
          this.caster.tagColor = '#EF4444';
          this.emitSound('ENTITY_GENERIC_EXPLODE', 0.6, 0.75);
          this.spawnParticles(20, this.caster.x, 0.6, 0, 0.4, 0.94, 0.26, 0.26, 0.05, 1.1);
        }
      } else {
        this.phaseText = 'Negative 2: Sunlight Burn & Hunger II';
        this.metricBadge = 'No Helmet Burn';
        this.hazards.sunBeamActive = true;
        if (t >= 18 && t % 12 === 0) {
          this.caster.fireKind = 'fire';
          this.caster.hurtFlashTicks = 5;
          this.caster.hp = Math.max(4, this.caster.hp - 2);
          this.caster.statusTag = 'BURN + HUNGER II';
          this.caster.tagColor = '#F97316';
          this.spawnParticles(8, this.caster.x, 0.65, 0, 0.3, 1.0, 0.42, 0.1, 0.06, 1.0);
        }
      }
    }

    // ---------------------------------------------------------
    // 3. ENDER
    // ---------------------------------------------------------
    else if (id === 'ender') {
      if (cat === 'active') {
        this.phaseText = 'Ender Border · 20b Arena & End Storm';
        this.metricBadge = t >= 55 && t <= 95 ? 'END STORM · STR II' : '5b Reach · 0:25';
        this.hazards.enderBorderScale = t <= 16 ? t / 16 : t >= 115 ? Math.max(0, (135 - t) / 20) : 1;
        if (t === 16) {
          this.caster.statusTag = 'STR I · REGEN I · 5b';
          this.caster.tagColor = '#B685FF';
          this.target.glowing = true;
          this.target.statusTag = 'SLOW II · GLOWING';
          this.target.tagColor = '#A855F7';
          this.emitSound('ITEM_TRIDENT_THUNDER', 0.7, 1.25);
        }
        if (t === 38) {
          this.hitTarget(4, 0.14, 0.14, 'NO MAGIC ITEMS', '#C084FC');
        }
        if (t === 58) {
          // 5s End Storm pulse
          this.caster.statusTag = 'STORM -> STR II (3s)';
          this.caster.tagColor = '#E9D5FF';
          this.target.hurtFlashTicks = 8;
          this.target.statusTag = 'WEAKNESS 255 (3s)';
          this.target.tagColor = '#EF4444';
          this.emitSound('ENTITY_GENERIC_EXPLODE', 0.85, 0.8);
          this.spawnParticles(32, 0, 0.6, 0, 1.8, 0.53, 0.24, 1.0, 0.07, 1.3);
        }
        if (t === 84) {
          this.hitTarget(6, 0.16, 0.2, 'STR II STRIKE', '#B685FF');
        }
      } else if (cat === 'passive') {
        this.phaseText = 'Eating -> 2 Shulker Bullets · 4b Reach';
        this.metricBadge = 'Poison + Blindness';
        if (t === 14) {
          this.caster.statusTag = 'EATING · SHULKER x2';
          this.caster.tagColor = '#C084FC';
          this.spawnProjectile('shulker_bullet', this.caster.x + 0.18, 0.68, -0.25, 0.12, 0.02, 0.015, 18);
          this.spawnProjectile('shulker_bullet', this.caster.x + 0.18, 0.68, 0.25, 0.12, 0.02, -0.015, 18);
        }
        if (t === 32) {
          this.hitTarget(3, 0.06, 0.18, 'POISON · BLINDNESS', '#2DD4BF');
        }
        if (t === 62) {
          // Void rescue demo: steps off edge -> teleports to spawn
          this.caster.x = -1.55;
          this.caster.y = -0.35;
          this.caster.statusTag = 'VOID -> TELEPORT';
          this.caster.tagColor = '#873CFF';
          this.spawnParticles(18, -1.55, 0.1, 0, 0.4, 0.53, 0.24, 1.0, 0.05, 1.1);
        }
        if (t === 74) {
          this.caster.x = 0;
          this.caster.y = 0.25;
          this.spawnParticles(22, 0, 0.45, 0, 0.45, 0.53, 0.24, 1.0, 0.06, 1.2);
          this.emitSound('SPEAR_LUNGE', 0.8, 1.3);
        }
      } else if (cat === 'negative1') {
        this.phaseText = 'Negative 1: 1.5x Non-Player / Projectile';
        this.metricBadge = '1.5x Damage Taken';
        if (t === 16) {
          this.spawnProjectile('arrow', 1.4, 0.65, 0, -0.14, 0, 0, 18);
        }
        if (t === 33) {
          this.caster.hurtFlashTicks = 10;
          this.caster.hp = 11;
          this.caster.vx = -0.16;
          this.caster.statusTag = '1.5x PROJ HIT';
          this.caster.tagColor = '#EF4444';
          this.emitSound('MACE_SMASH', 0.8, 0.9);
          this.spawnParticles(18, this.caster.x, 0.6, 0, 0.35, 0.94, 0.26, 0.26, 0.05, 1.15);
        }
      } else {
        this.phaseText = 'Negative 2: Slowness I Outside End';
        this.metricBadge = 'No Speed Boost';
        if (t >= 10 && t <= 70) {
          this.caster.vx = 0.024;
          this.caster.statusTag = 'SLOWNESS I (NO END)';
          this.caster.tagColor = '#F97316';
        }
      }
    }

    // ---------------------------------------------------------
    // 4. WIND (breeze)
    // ---------------------------------------------------------
    else if (id === 'breeze') {
      if (cat === 'active') {
        this.phaseText = 'Tornado Charges · 3 Wind Charges -> 5s Tornado';
        this.metricBadge = '3 Charges · 5s Vortex';
        if (t === 12 || t === 22 || t === 32) {
          this.caster.swingTicks = 5;
          this.spawnProjectile('wind_charge', this.caster.x + 0.2, 0.62, (t - 22) * 0.02, 0.14, 0, 0, 16);
          this.emitSound('ENTITY_BREEZE_DEFLECT', 0.75, 1.1 + (t - 12) * 0.02);
        }
        if (t >= 34 && t <= 112) {
          this.hazards.tornadoStrength = Math.min(1, (t - 34) / 14);
          this.hazards.tornadoX = this.target.x;
          this.target.y = Math.max(this.target.y, 0.45 + Math.sin(t * 0.35) * 0.25);
          this.target.vy = 0.05;
          this.target.statusTag = 'TORNADO VORTEX 5s';
          this.target.tagColor = '#5EEAD4';
          this.spawnParticles(2, this.target.x, 0.5, 0, 0.5, 0.37, 0.92, 0.83, 0.08, 1.0);
        } else if (t > 112) {
          this.hazards.tornadoStrength = Math.max(0, 1 - (t - 112) / 16);
        }
      } else if (cat === 'passive') {
        this.phaseText = 'Projectile Deflect & 3rd-Hit Auto Crit';
        this.metricBadge = 'Speed II · 3rd Auto Crit';
        if (t === 10) {
          this.target.swingTicks = 6;
          this.spawnProjectile('arrow', this.target.x - 0.2, 0.64, 0, -0.14, 0, 0, 16);
        }
        if (t === 25) {
          // Deflect back toward caster look dir
          this.caster.statusTag = 'DEFLECTED BACK';
          this.caster.tagColor = '#5EEAD4';
          this.emitSound('ENTITY_BREEZE_DEFLECT', 0.85, 0.95);
          this.spawnProjectile('arrow', this.caster.x + 0.2, 0.64, 0, 0.16, 0, 0, 14);
        }
        if (t === 40) this.hitTarget(3, 0.08, 0.08, 'HIT 1/3', '#99F6E4');
        if (t === 55) this.hitTarget(3, 0.08, 0.08, 'HIT 2/3', '#99F6E4');
        if (t === 70) {
          this.hitTarget(6, 0.18, 0.22, '3RD HIT AUTO CRIT', '#FACC15');
          this.spawnParticles(24, this.target.x, 0.7, 0, 0.45, 0.98, 0.8, 0.1, 0.07, 1.25);
        }
      } else if (cat === 'negative1') {
        this.phaseText = 'Negative 1: Attacks Deal 2 Less Damage';
        this.metricBadge = '-2 Attack Damage';
        if (t === 28) {
          this.hitTarget(1, 0.05, 0.06, '-2 DMG PENALTY', '#F97316');
        }
      } else {
        this.phaseText = 'Negative 2: Extended Item Cooldowns';
        this.metricBadge = 'Shield 7.5s · WC/Pearl 3s';
        if (t >= 18) {
          this.caster.shieldStunned = true;
          this.caster.statusTag = 'SHIELD 7.5s · WC 3s';
          this.caster.tagColor = '#EF4444';
        }
      }
    }

    // ---------------------------------------------------------
    // 5. FIRE
    // ---------------------------------------------------------
    else if (id === 'fire') {
      if (cat === 'active') {
        // Lava Pit: expands to 10b, +130°/s -> 520°
        const temp = Math.min(520, Math.round((t / 95) * 520));
        this.hazards.lavaTempDeg = temp;
        this.hazards.lavaRadius = Math.min(1.85, (t / 40) * 1.85);
        this.hazards.lavaBluePhase = temp >= 390;
        this.phaseText = `Lava Pit · ${temp}° (Max 520°)`;
        this.metricBadge = `${temp}° · All Attacks Crit`;

        if (t === 24) {
          this.caster.shieldStunned = true;
          this.caster.statusTag = '130°+: EVAP + STUN';
          this.caster.tagColor = '#FDBA74';
          this.spawnParticles(18, 0, 0.25, 0, 0.9, 0.85, 0.9, 0.95, 0.08, 1.1);
        }
        if (t === 48) {
          this.target.fireKind = 'fire';
          this.hitTarget(4, 0.1, 0.14, '260°+: FIRE + CRIT', '#FF6B1A');
        }
        if (t === 72) {
          this.target.fireKind = 'blue_fire';
          this.hitTarget(5, 0.12, 0.16, '390°+: BLUE FIRE 1.25x', '#38BDF8');
        }
        if (t >= 95 && t % 10 === 0) {
          this.target.armorPct = Math.max(20, this.target.armorPct - 18);
          this.target.shieldStunned = true;
          this.target.statusTag = '520°+: -10 DURA/s';
          this.target.tagColor = '#38BDF8';
          this.spawnParticles(10, this.target.x, 0.55, 0, 0.35, 0.22, 0.74, 0.97, 0.06, 1.0);
        }
      } else if (cat === 'passive') {
        this.phaseText = 'Fire Res · 15th Hit Radioactive / Blue Fire';
        this.metricBadge = '1 HP / 0.25s Tick';
        if (t === 15) {
          this.caster.statusTag = 'FIRE RESISTANCE';
          this.caster.tagColor = '#FDBA74';
        }
        if (t === 36) {
          this.hitTarget(4, 0.1, 0.14, '15TH: RADIOACTIVE FIRE', '#84CC16');
          this.target.fireKind = 'radioactive';
        }
        if (t > 40 && t < 96 && t % 5 === 0) {
          this.target.hp = Math.max(2, this.target.hp - 1);
          this.target.hurtFlashTicks = 3;
          this.spawnParticles(8, this.target.x, 0.55, 0, 0.35, 0.52, 0.8, 0.09, 0.05, 1.0);
        }
      } else if (cat === 'negative1') {
        this.phaseText = 'Negative 1: Shield Burns Over Time';
        this.metricBadge = 'Shield Burn Active';
        if (t % 12 === 0) {
          this.caster.fireKind = 'fire';
          this.caster.shieldStunned = t > 48;
          this.caster.armorPct = Math.max(25, this.caster.armorPct - 12);
          this.caster.statusTag = this.caster.shieldStunned ? 'SHIELD BURNT' : 'SHIELD BURNING';
          this.caster.tagColor = '#EF4444';
          this.spawnParticles(8, this.caster.x + 0.15, 0.5, 0.15, 0.2, 1, 0.42, 0.1, 0.05, 0.9);
        }
      } else {
        this.phaseText = 'Negative 2: 1.3x Damage In Water';
        this.metricBadge = '1.3x Water Vulnerability';
        this.hazards.waterPoolActive = true;
        if (t === 34) {
          this.target.swingTicks = 8;
          this.caster.hurtFlashTicks = 10;
          this.caster.hp = 10;
          this.caster.statusTag = '1.3x WATER DMG';
          this.caster.tagColor = '#38BDF8';
          this.emitSound('MACE_SMASH', 0.8, 0.9);
        }
      }
    }

    // ---------------------------------------------------------
    // 6. VELOCITY
    // ---------------------------------------------------------
    else if (id === 'velocity') {
      if (cat === 'active') {
        this.phaseText = 'Dash · Speed VI & Triple Invincibility Frames';
        this.metricBadge = 'Speed VI · 3x I-Frames';
        if (t >= 15 && t <= 32) {
          this.caster.vx = 0.22;
          this.caster.opacity = 0.55;
          this.caster.statusTag = 'DASH · 3x I-FRAMES';
          this.caster.tagColor = '#22D3EE';
          this.spawnParticles(4, this.caster.x, 0.45, 0, 0.25, 0.13, 0.83, 0.93, 0.02, 1.15);
          if (t === 15) this.emitSound('SPEAR_LUNGE', 0.85, 1.35);
        } else if (t === 34) {
          this.caster.opacity = 1;
          this.hitTarget(4, 0.18, 0.2, 'SPEED VI COMBO', '#A5F3FC');
        } else if (t >= 48 && t <= 66) {
          this.caster.vx = -0.18;
        }
      } else if (cat === 'passive') {
        if (t < 38) {
          this.phaseText = 'Crouch No-KB & Feather Velocity Reset';
          this.metricBadge = '1.5x Proj · Feather Reset';
          this.caster.crouching = t < 24;
          if (t === 28) {
            this.caster.heldItem = 'feather';
            this.caster.vy = 0.18;
            this.caster.vx = -0.14;
          }
          if (t === 36) {
            this.caster.vx = 0;
            this.caster.vy = 0;
            this.caster.statusTag = 'VELOCITY RESET (0,0)';
            this.caster.tagColor = '#22D3EE';
            this.spawnParticles(14, this.caster.x, 0.5, 0, 0.35, 0.65, 0.95, 0.99, 0.03, 1.0);
          }
        } else {
          this.phaseText = '3 Hits After Shield Stun -> 15s Shield Lock';
          this.metricBadge = '15s Shield Lock';
          this.caster.heldItem = 'sword';
          if (t === 44) {
            this.target.blockingShield = true;
          }
          if (t === 56) {
            this.target.blockingShield = false;
            this.target.shieldStunned = true;
            this.hitTarget(2, 0.05, 0.08, 'SHIELD STUNNED', '#FACC15');
          }
          if (t === 62 || t === 68 || t === 74) {
            this.hitTarget(3, 0.08, 0.1, t === 74 ? '15s SHIELD LOCK!' : `COMBO ${Math.floor((t - 56) / 6)}/3`, '#22D3EE');
          }
        }
      } else if (cat === 'negative1') {
        this.phaseText = 'Negative 1: Hunger II When Moving';
        this.metricBadge = 'Moving -> Hunger II';
        if (t >= 12 && t <= 68) {
          this.caster.vx = 0.075 * Math.sin(t * 0.12);
          this.caster.statusTag = 'HUNGER II DRAIN';
          this.caster.tagColor = '#F97316';
        }
      } else {
        this.phaseText = 'Negative 2: Slowness Under 5 Hearts';
        this.metricBadge = '< 5 Hearts -> Slowness';
        this.caster.hp = 8;
        this.caster.vx = 0.02;
        this.caster.statusTag = '4♥ -> SLOWNESS';
        this.caster.tagColor = '#EF4444';
      }
    }

    // ---------------------------------------------------------
    // 7. INVINCIBILITY
    // ---------------------------------------------------------
    else if (id === 'invin') {
      if (cat === 'active') {
        this.phaseText = 'Bulletproof · Res II · 12b Shield Disable · Steal Dura';
        this.metricBadge = 'RES II · 12b Lock · 0:20';
        if (t === 16) {
          this.caster.statusTag = 'RES II · BULLETPROOF';
          this.caster.tagColor = '#EAB308';
          this.target.blockingShield = false;
          this.target.shieldStunned = true;
          this.target.statusTag = '12b SHIELD DISABLED';
          this.target.tagColor = '#EF4444';
          this.emitSound('BLOCK_ANVIL_LAND', 0.85, 0.9);
          this.spawnParticles(28, 0, 0.45, 0, 1.5, 0.92, 0.7, 0.03, 0.06, 1.2);
        }
        if (t === 40 || t === 64) {
          this.target.armorPct = Math.max(20, this.target.armorPct - 28);
          this.caster.armorPct = Math.min(100, this.caster.armorPct + 12);
          this.hitTarget(4, 0.12, 0.14, 'ARMOR DURA STOLEN', '#FACC15');
        }
      } else if (cat === 'passive') {
        if (t <= 48) {
          this.phaseText = 'Iron Ingot Right-Click (+50 Armor Dura)';
          this.metricBadge = 'Res I · +50 Repair';
          if (t === 22) {
            this.caster.swingTicks = 6;
            this.caster.armorPct = 95;
            this.caster.statusTag = '+50 ARMOR REPAIRED';
            this.caster.tagColor = '#FACC15';
            this.emitSound('BLOCK_ANVIL_LAND', 0.75, 1.25);
            this.spawnParticles(18, this.caster.x, 0.6, 0, 0.4, 0.98, 0.82, 0.18, 0.05, 1.1);
          }
        } else {
          this.phaseText = 'Stunning Enemy Shield Unstuns Yours';
          this.metricBadge = 'Shield Reset Proc';
          this.caster.heldItem = 'sword';
          if (t === 55) {
            this.caster.shieldStunned = true;
            this.target.blockingShield = true;
          }
          if (t === 74) {
            this.target.blockingShield = false;
            this.target.shieldStunned = true;
            this.caster.shieldStunned = false;
            this.caster.blockingShield = true;
            this.caster.statusTag = 'SELF SHIELD UNSTUNNED';
            this.caster.tagColor = '#22C55E';
            this.emitSound('PLAYER_LEVELUP', 0.8, 1.2);
          }
        }
      } else {
        this.phaseText = 'Negative 1: Shield Broken -> Weakness II & Blindness I (3s)';
        this.metricBadge = '3s Debuff Penalty';
        if (t === 28) {
          this.target.swingTicks = 8;
          this.caster.blockingShield = false;
          this.caster.shieldStunned = true;
          this.caster.hurtFlashTicks = 8;
          this.caster.statusTag = 'WEAK II · BLIND I 3s';
          this.caster.tagColor = '#EF4444';
          this.emitSound('MACE_SMASH', 0.85, 0.75);
        }
      }
    }

    // ---------------------------------------------------------
    // 8. OCEAN
    // ---------------------------------------------------------
    else if (id === 'ocean') {
      if (cat === 'active') {
        this.phaseText = 'Ocean Guardian · 7b Drowning Wave & Adventure';
        this.metricBadge = '7b Wave · Adventure 7s';
        if (t >= 14 && t <= 85) {
          this.hazards.oceanWaveRadius = Math.min(1.85, ((t - 14) / 28) * 1.85);
          if (t === 26) {
            this.emitSound('ITEM_TRIDENT_THUNDER', 0.8, 1.15);
            this.target.hurtFlashTicks = 8;
            this.target.hp = 12;
            this.target.statusTag = 'DROWNING · ADVENTURE';
            this.target.tagColor = '#38BDF8';
            this.spawnParticles(28, this.target.x, 0.55, 0, 0.85, 0.22, 0.74, 0.97, 0.06, 1.2);
          }
        } else if (t > 85) {
          this.hazards.oceanWaveRadius = Math.max(0, 1.85 * (1 - (t - 85) / 20));
        }
      } else if (cat === 'passive') {
        this.phaseText = 'Trident 1.25x & Shield Bypass · Water Unbreakable';
        this.metricBadge = '1.25x Trident · Bypass';
        if (t === 20) {
          this.caster.statusTag = 'RIPTIDE 2x LUNGE';
          this.caster.tagColor = '#38BDF8';
          this.caster.vx = 0.19;
          this.caster.vy = 0.2;
          this.emitSound('SPEAR_LUNGE', 0.85, 1.1);
        }
        if (t === 40) {
          this.target.blockingShield = false;
          this.target.shieldStunned = true;
          this.hitTarget(6, 0.16, 0.18, 'SHIELD BYPASSED 1.25x', '#7DD3FC');
        }
        if (t === 74) {
          this.caster.armorPct = 100;
          this.caster.statusTag = 'WATER: UNBREAKABLE';
          this.caster.tagColor = '#2DD4BF';
        }
      } else if (cat === 'negative1') {
        this.phaseText = 'Negative 1: 2x Armor Durability Damage (25%)';
        this.metricBadge = '25% -> 2x Armor Wear';
        if (t === 28 || t === 52) {
          this.target.swingTicks = 7;
          this.caster.hurtFlashTicks = 7;
          this.caster.armorPct = Math.max(25, this.caster.armorPct - 32);
          this.caster.statusTag = '2x ARMOR CRACK';
          this.caster.tagColor = '#F97316';
          this.emitSound('MACE_SMASH', 0.75, 0.9);
        }
      } else {
        this.phaseText = 'Negative 2: Fire Deals 3x Damage';
        this.metricBadge = '3x Fire Multiplier';
        if (t % 14 === 0 && t <= 70) {
          this.caster.fireKind = 'fire';
          this.caster.hurtFlashTicks = 7;
          this.caster.hp = Math.max(2, this.caster.hp - 3);
          this.caster.statusTag = '3x FIRE DAMAGE';
          this.caster.tagColor = '#EF4444';
          this.spawnParticles(10, this.caster.x, 0.65, 0, 0.3, 1, 0.35, 0.1, 0.06, 1.0);
        }
      }
    }

    // ---------------------------------------------------------
    // 9. HEALTH
    // ---------------------------------------------------------
    else if (id === 'health') {
      if (cat === 'active') {
        this.phaseText = 'Ancient Healing · Boost II · Auto-Repair · Poppy';
        this.metricBadge = 'Full Heal + +3♥ Poppy';
        if (t === 18) {
          this.caster.maxHp = 24;
          this.caster.hp = 24;
          this.caster.armorPct = 100;
          this.caster.statusTag = 'BOOST II · AUTO REPAIR';
          this.caster.tagColor = '#10B981';
          this.emitSound('PLAYER_LEVELUP', 0.85, 1.15);
          this.spawnParticles(24, this.caster.x, 0.65, 0, 0.55, 0.96, 0.25, 0.37, 0.07, 1.2);
        }
        if (t === 50) {
          this.caster.heldItem = 'poppy';
          this.caster.swingTicks = 7;
        }
        if (t === 66) {
          this.caster.absorptionHp = 4;
          this.caster.statusTag = 'POPPY +3♥ · ABS I';
          this.caster.tagColor = '#FACC15';
          this.emitSound('PLAYER_LEVELUP', 0.75, 1.4);
          this.spawnParticles(18, this.caster.x, 0.7, 0, 0.4, 0.98, 0.8, 0.1, 0.06, 1.1);
        }
      } else if (cat === 'passive') {
        this.phaseText = 'Crits Clear Absorption · Regen -> Speed III';
        this.metricBadge = 'Clear Abs · Speed III';
        if (t === 22) {
          this.caster.vy = 0.22; // Jump for crit
          this.caster.vx = 0.11;
        }
        if (t === 34) {
          this.target.absorptionHp = 0;
          this.hitTarget(5, 0.14, 0.14, 'ABSORPTION CLEARED', '#F43F5E');
          this.spawnParticles(18, this.target.x, 0.75, 0, 0.4, 0.98, 0.8, 0.1, 0.06, 1.1);
        }
        if (t === 62) {
          this.caster.statusTag = 'REGEN -> SPEED III';
          this.caster.tagColor = '#10B981';
          this.caster.vx = 0.14;
        }
      } else if (cat === 'negative1') {
        this.phaseText = 'Negative 1: < 7 Hearts -> Blindness I';
        this.metricBadge = '6♥ -> Blindness I';
        this.caster.hp = 12;
        this.caster.statusTag = 'BLINDNESS I (<7♥)';
        this.caster.tagColor = '#F97316';
      } else {
        this.phaseText = 'Negative 2: < 4 Hearts -> Weakness I';
        this.metricBadge = '3♥ -> Weakness I';
        this.caster.hp = 6;
        this.caster.statusTag = 'WEAKNESS I (<4♥)';
        this.caster.tagColor = '#EF4444';
      }
    }
  }

  public getInterpolatedPose(
    role: 'caster' | 'target',
    alpha: number,
  ): CharacterVisualPose {
    const e = role === 'caster' ? this.caster : this.target;
    const x = e.prevX + (e.x - e.prevX) * alpha;
    const y = e.prevY + (e.y - e.prevY) * alpha;
    const z = e.prevZ + (e.z - e.prevZ) * alpha;
    const walkPhase = e.prevWalkPhase + (e.walkPhase - e.prevWalkPhase) * alpha;
    const swingProgress = e.swingTicks > 0 ? Math.max(0, Math.min(1, 1 - e.swingTicks / 8)) : 0;
    const hurtFlash = Math.min(1, e.hurtFlashTicks / 8);

    const hud: CharacterHudState = {
      hp: e.hp,
      maxHp: e.maxHp,
      absorptionHp: e.absorptionHp,
      armorPct: e.armorPct,
      statusTag: e.statusTag,
      tagColor: e.tagColor,
    };

    return {
      x,
      y,
      z,
      yaw: e.yaw,
      walkPhase,
      walkSpeed: e.walkSpeed,
      swingProgress,
      crouching: e.crouching,
      blockingShield: e.blockingShield,
      shieldStunned: e.shieldStunned,
      hasHelmet: e.hasHelmet,
      hasArmor: e.hasArmor,
      hurtFlash,
      opacity: e.opacity,
      glowing: e.glowing,
      fireKind: e.fireKind,
      heldItem: e.heldItem,
      hud,
    };
  }

  public getSnapshot(): SimulationUiSnapshot {
    return {
      corruptionId: this.corruptionId,
      category: this.category,
      tick: this.tick,
      durationTicks: this.durationTicks,
      finished: this.finished,
      phaseText: this.phaseText,
      metricBadge: this.metricBadge,
    };
  }
}
