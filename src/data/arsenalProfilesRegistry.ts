import { WEAPONS_SMP_REGISTRY, type WeaponClass, type WeaponsSmpEntry } from './weaponsSmpRegistry';

export type FracturePatternKey =
  | 'silk_threads'        // 01 weaving
  | 'monolith_plates'     // 02 resistance
  | 'slipstream_streaks'  // 03 speed
  | 'phase_dissolve'      // 04 invisibility
  | 'harmonic_rise'       // 05 regeneration
  | 'gilded_cascade'      // 06 saturation
  | 'quarry_shear'        // 07 haste
  | 'berserk_fission'     // 08 strength
  | 'blink_vector'        // 09 dash
  | 'void_collapse'       // 10 voidfang
  | 'tempest_arc'         // 11 stormbreaker
  | 'crystalline_shatter' // 12 freeze
  | 'crescent_reap'       // 13 scythe
  | 'thermal_mirage'      // 14 fireshield
  | 'skyward_currents'    // 15 flightsword
  | 'branching_arcs'      // 16 lightningsword
  | 'tethered_web'        // 17 cobwebaxe
  | 'singularity_orbit'   // 18 gravityaxe
  | 'tensioned_arcs'      // 19 grapplebow
  | 'kinetic_shockwave'   // 20 dashmace
  | 'verdict_anvil'       // 21 banhammer
  | 'slag_convection'     // 22 smelter
  | 'timber_grain'        // 23 lumberjack
  | 'seismic_cleavage'    // 24 impact
  | 'sovereign_halo'      // 25 monarchcrown
  | 'prismatic_facets'    // 26 fortune_blade
  | 'solar_flare'         // 27 flame_blade
  | 'petal_drift'         // 28 bloom_blade
  | 'sculk_creeping'      // 29 ancient_blade
  | 'ender_rift'          // 30 dragonrend
  | 'hydro_current'       // 31 tidebreaker
  | 'symbiote_tendrils'   // 32 wither_symbiote
  | 'omen_sigil';         // 33 omen

export type WeaponShaderEffectKind =
  | 'flow'
  | 'crystal'
  | 'electric'
  | 'spatial'
  | 'heat'
  | 'water'
  | 'sculk'
  | 'erosion';

export interface WeaponDynamicLightingSpec {
  keyColor: string;
  keyIntensity: number;
  fillColor: string;
  fillIntensity: number;
  rimColor: string;
  rimIntensity: number;
  accentColor: string;
  accentIntensity: number;
  emissiveIntensity: number;
  shadowSoftness: number;
}

export interface WeaponFractureMotionParams {
  patternIndex: number; // 0..32 passed to GPU shader
  patternKey: FracturePatternKey;
  spreadRadius: number;
  swirlTurns: number;
  axialStretch: number; // filament elongation vs shatter compression
  verticalLift: number;
  snappingSharpness: number;
  turbulenceFreq: number;
}

export interface WeaponShaderPresentationSpec {
  effectKind: WeaponShaderEffectKind;
  intensity: number;
  speed: number;
}

export interface ArsenalWeaponProfile {
  weapon: WeaponsSmpEntry;
  fracture: WeaponFractureMotionParams;
  lighting: WeaponDynamicLightingSpec;
  shader: WeaponShaderPresentationSpec;
  explodeAxis: 'y' | 'radial' | 'hybrid';
  explodeMaxOffset: number;
  recommendedViewportHeightRatio: number;
}

const FRACTURE_PATTERN_CONFIGS: Record<
  string,
  Omit<WeaponFractureMotionParams, 'patternIndex'> & {
    shaderKind: WeaponShaderEffectKind;
    shaderIntensity: number;
    shaderSpeed: number;
  }
> = {
  weaving: {
    patternKey: 'silk_threads',
    spreadRadius: 2.2,
    swirlTurns: 1.4,
    axialStretch: 2.6,
    verticalLift: 0.35,
    snappingSharpness: 1.5,
    turbulenceFreq: 3.6,
    shaderKind: 'flow',
    shaderIntensity: 0.24,
    shaderSpeed: 1.6,
  },
  resistance: {
    patternKey: 'monolith_plates',
    spreadRadius: 1.45,
    swirlTurns: 0.25,
    axialStretch: 0.85,
    verticalLift: 0.1,
    snappingSharpness: 2.4,
    turbulenceFreq: 1.2,
    shaderKind: 'erosion',
    shaderIntensity: 0.2,
    shaderSpeed: 1.0,
  },
  speed: {
    patternKey: 'slipstream_streaks',
    spreadRadius: 3.1,
    swirlTurns: 0.4,
    axialStretch: 3.2,
    verticalLift: 0.15,
    snappingSharpness: 2.8,
    turbulenceFreq: 4.5,
    shaderKind: 'flow',
    shaderIntensity: 0.28,
    shaderSpeed: 2.8,
  },
  invisibility: {
    patternKey: 'phase_dissolve',
    spreadRadius: 1.85,
    swirlTurns: 0.8,
    axialStretch: 1.2,
    verticalLift: 0.65,
    snappingSharpness: 1.1,
    turbulenceFreq: 2.2,
    shaderKind: 'spatial',
    shaderIntensity: 0.26,
    shaderSpeed: 1.2,
  },
  regeneration: {
    patternKey: 'harmonic_rise',
    spreadRadius: 1.75,
    swirlTurns: 1.1,
    axialStretch: 1.3,
    verticalLift: 1.15,
    snappingSharpness: 1.4,
    turbulenceFreq: 2.4,
    shaderKind: 'flow',
    shaderIntensity: 0.24,
    shaderSpeed: 1.4,
  },
  saturation: {
    patternKey: 'gilded_cascade',
    spreadRadius: 1.65,
    swirlTurns: 0.9,
    axialStretch: 1.1,
    verticalLift: -0.45,
    snappingSharpness: 1.7,
    turbulenceFreq: 2.0,
    shaderKind: 'flow',
    shaderIntensity: 0.22,
    shaderSpeed: 1.3,
  },
  haste: {
    patternKey: 'quarry_shear',
    spreadRadius: 2.05,
    swirlTurns: 0.35,
    axialStretch: 1.15,
    verticalLift: 0.25,
    snappingSharpness: 2.5,
    turbulenceFreq: 3.1,
    shaderKind: 'erosion',
    shaderIntensity: 0.22,
    shaderSpeed: 2.2,
  },
  strength: {
    patternKey: 'berserk_fission',
    spreadRadius: 2.45,
    swirlTurns: 0.65,
    axialStretch: 1.4,
    verticalLift: 0.4,
    snappingSharpness: 2.6,
    turbulenceFreq: 3.4,
    shaderKind: 'heat',
    shaderIntensity: 0.32,
    shaderSpeed: 2.0,
  },
  dash: {
    patternKey: 'blink_vector',
    spreadRadius: 3.3,
    swirlTurns: 0.2,
    axialStretch: 3.4,
    verticalLift: 0.2,
    snappingSharpness: 3.0,
    turbulenceFreq: 4.2,
    shaderKind: 'electric',
    shaderIntensity: 0.3,
    shaderSpeed: 2.6,
  },
  voidfang: {
    patternKey: 'void_collapse',
    spreadRadius: 2.3,
    swirlTurns: 2.6,
    axialStretch: 1.45,
    verticalLift: 0.05,
    snappingSharpness: 2.2,
    turbulenceFreq: 3.8,
    shaderKind: 'spatial',
    shaderIntensity: 0.36,
    shaderSpeed: 1.9,
  },
  stormbreaker: {
    patternKey: 'tempest_arc',
    spreadRadius: 2.6,
    swirlTurns: 2.2,
    axialStretch: 1.85,
    verticalLift: 0.5,
    snappingSharpness: 2.1,
    turbulenceFreq: 4.1,
    shaderKind: 'electric',
    shaderIntensity: 0.3,
    shaderSpeed: 2.1,
  },
  freeze: {
    patternKey: 'crystalline_shatter',
    spreadRadius: 2.1,
    swirlTurns: 0.15,
    axialStretch: 1.0,
    verticalLift: 0.12,
    snappingSharpness: 3.2,
    turbulenceFreq: 1.6,
    shaderKind: 'crystal',
    shaderIntensity: 0.34,
    shaderSpeed: 1.1,
  },
  scythe: {
    patternKey: 'crescent_reap',
    spreadRadius: 2.55,
    swirlTurns: 1.85,
    axialStretch: 2.0,
    verticalLift: 0.2,
    snappingSharpness: 2.0,
    turbulenceFreq: 2.9,
    shaderKind: 'spatial',
    shaderIntensity: 0.28,
    shaderSpeed: 1.7,
  },
  fireshield: {
    patternKey: 'thermal_mirage',
    spreadRadius: 1.85,
    swirlTurns: 0.75,
    axialStretch: 1.35,
    verticalLift: 1.25,
    snappingSharpness: 1.4,
    turbulenceFreq: 4.4,
    shaderKind: 'heat',
    shaderIntensity: 0.38,
    shaderSpeed: 2.4,
  },
  flightsword: {
    patternKey: 'skyward_currents',
    spreadRadius: 2.4,
    swirlTurns: 1.3,
    axialStretch: 2.2,
    verticalLift: 1.45,
    snappingSharpness: 1.6,
    turbulenceFreq: 2.8,
    shaderKind: 'flow',
    shaderIntensity: 0.28,
    shaderSpeed: 1.8,
  },
  lightningsword: {
    patternKey: 'branching_arcs',
    spreadRadius: 2.65,
    swirlTurns: 0.45,
    axialStretch: 2.1,
    verticalLift: 0.45,
    snappingSharpness: 3.4,
    turbulenceFreq: 6.2,
    shaderKind: 'electric',
    shaderIntensity: 0.38,
    shaderSpeed: 3.1,
  },
  cobwebaxe: {
    patternKey: 'tethered_web',
    spreadRadius: 2.15,
    swirlTurns: 1.6,
    axialStretch: 2.45,
    verticalLift: 0.2,
    snappingSharpness: 1.7,
    turbulenceFreq: 2.3,
    shaderKind: 'erosion',
    shaderIntensity: 0.22,
    shaderSpeed: 1.2,
  },
  gravityaxe: {
    patternKey: 'singularity_orbit',
    spreadRadius: 2.85,
    swirlTurns: 3.1,
    axialStretch: 1.3,
    verticalLift: 0.0,
    snappingSharpness: 2.5,
    turbulenceFreq: 3.3,
    shaderKind: 'spatial',
    shaderIntensity: 0.35,
    shaderSpeed: 2.2,
  },
  grapplebow: {
    patternKey: 'tensioned_arcs',
    spreadRadius: 2.4,
    swirlTurns: 0.6,
    axialStretch: 2.5,
    verticalLift: 0.75,
    snappingSharpness: 2.1,
    turbulenceFreq: 2.1,
    shaderKind: 'flow',
    shaderIntensity: 0.24,
    shaderSpeed: 1.5,
  },
  dashmace: {
    patternKey: 'kinetic_shockwave',
    spreadRadius: 2.5,
    swirlTurns: 0.5,
    axialStretch: 1.2,
    verticalLift: 0.3,
    snappingSharpness: 2.9,
    turbulenceFreq: 3.5,
    shaderKind: 'electric',
    shaderIntensity: 0.26,
    shaderSpeed: 2.2,
  },
  banhammer: {
    patternKey: 'verdict_anvil',
    spreadRadius: 2.2,
    swirlTurns: 0.2,
    axialStretch: 1.1,
    verticalLift: -0.95,
    snappingSharpness: 3.1,
    turbulenceFreq: 2.4,
    shaderKind: 'heat',
    shaderIntensity: 0.28,
    shaderSpeed: 1.5,
  },
  smelter: {
    patternKey: 'slag_convection',
    spreadRadius: 1.8,
    swirlTurns: 0.85,
    axialStretch: 1.25,
    verticalLift: 0.95,
    snappingSharpness: 1.6,
    turbulenceFreq: 3.7,
    shaderKind: 'heat',
    shaderIntensity: 0.32,
    shaderSpeed: 1.9,
  },
  lumberjack: {
    patternKey: 'timber_grain',
    spreadRadius: 1.95,
    swirlTurns: 0.3,
    axialStretch: 1.9,
    verticalLift: -0.3,
    snappingSharpness: 2.3,
    turbulenceFreq: 1.9,
    shaderKind: 'erosion',
    shaderIntensity: 0.18,
    shaderSpeed: 1.1,
  },
  impact: {
    patternKey: 'seismic_cleavage',
    spreadRadius: 2.4,
    swirlTurns: 0.45,
    axialStretch: 1.5,
    verticalLift: 0.25,
    snappingSharpness: 2.9,
    turbulenceFreq: 3.2,
    shaderKind: 'heat',
    shaderIntensity: 0.28,
    shaderSpeed: 1.8,
  },
  monarchcrown: {
    patternKey: 'sovereign_halo',
    spreadRadius: 1.9,
    swirlTurns: 2.0,
    axialStretch: 1.05,
    verticalLift: 0.55,
    snappingSharpness: 2.0,
    turbulenceFreq: 1.7,
    shaderKind: 'crystal',
    shaderIntensity: 0.26,
    shaderSpeed: 1.2,
  },
  fortune_blade: {
    patternKey: 'prismatic_facets',
    spreadRadius: 2.2,
    swirlTurns: 1.35,
    axialStretch: 1.35,
    verticalLift: 0.45,
    snappingSharpness: 2.4,
    turbulenceFreq: 2.6,
    shaderKind: 'crystal',
    shaderIntensity: 0.3,
    shaderSpeed: 1.5,
  },
  flame_blade: {
    patternKey: 'solar_flare',
    spreadRadius: 2.35,
    swirlTurns: 1.55,
    axialStretch: 1.75,
    verticalLift: 1.1,
    snappingSharpness: 1.8,
    turbulenceFreq: 4.5,
    shaderKind: 'heat',
    shaderIntensity: 0.36,
    shaderSpeed: 2.5,
  },
  bloom_blade: {
    patternKey: 'petal_drift',
    spreadRadius: 2.45,
    swirlTurns: 1.9,
    axialStretch: 1.45,
    verticalLift: 0.8,
    snappingSharpness: 1.2,
    turbulenceFreq: 2.5,
    shaderKind: 'flow',
    shaderIntensity: 0.28,
    shaderSpeed: 1.4,
  },
  ancient_blade: {
    patternKey: 'sculk_creeping',
    spreadRadius: 2.05,
    swirlTurns: 1.45,
    axialStretch: 1.65,
    verticalLift: 0.15,
    snappingSharpness: 2.1,
    turbulenceFreq: 3.9,
    shaderKind: 'sculk',
    shaderIntensity: 0.38,
    shaderSpeed: 1.7,
  },
  dragonrend: {
    patternKey: 'ender_rift',
    spreadRadius: 2.95,
    swirlTurns: 2.3,
    axialStretch: 2.25,
    verticalLift: 0.45,
    snappingSharpness: 2.3,
    turbulenceFreq: 4.0,
    shaderKind: 'spatial',
    shaderIntensity: 0.36,
    shaderSpeed: 2.0,
  },
  tidebreaker: {
    patternKey: 'hydro_current',
    spreadRadius: 2.55,
    swirlTurns: 1.7,
    axialStretch: 2.05,
    verticalLift: 0.3,
    snappingSharpness: 1.5,
    turbulenceFreq: 3.2,
    shaderKind: 'water',
    shaderIntensity: 0.36,
    shaderSpeed: 2.1,
  },
  wither_symbiote: {
    patternKey: 'symbiote_tendrils',
    spreadRadius: 2.35,
    swirlTurns: 2.45,
    axialStretch: 2.4,
    verticalLift: 0.25,
    snappingSharpness: 1.8,
    turbulenceFreq: 4.3,
    shaderKind: 'sculk',
    shaderIntensity: 0.34,
    shaderSpeed: 1.9,
  },
  omen: {
    patternKey: 'omen_sigil',
    spreadRadius: 2.25,
    swirlTurns: 1.8,
    axialStretch: 1.5,
    verticalLift: 0.35,
    snappingSharpness: 2.5,
    turbulenceFreq: 2.7,
    shaderKind: 'crystal',
    shaderIntensity: 0.32,
    shaderSpeed: 1.5,
  },
};

function deriveLightingForWeapon(w: WeaponsSmpEntry): WeaponDynamicLightingSpec {
  const isDarkBody =
    w.id === 'ancient_blade' ||
    w.id === 'wither_symbiote' ||
    w.id === 'voidfang' ||
    w.id === 'omen' ||
    w.id === 'banhammer';

  return {
    keyColor: '#F5F7FB',
    keyIntensity: isDarkBody ? 2.55 : 2.15,
    fillColor: w.visualFx.secondaryHex,
    fillIntensity: isDarkBody ? 1.45 : 0.95,
    rimColor: w.visualFx.primaryHex,
    rimIntensity: isDarkBody ? 2.9 : 2.1,
    accentColor: w.visualFx.glowHex,
    accentIntensity: 1.4,
    emissiveIntensity: w.visualFx.hasAnimatedLayer ? 0.45 : 0.18,
    shadowSoftness: w.category === 'relic' ? 0.55 : 0.72,
  };
}

function deriveExplodeAxis(weaponClass: WeaponClass): 'y' | 'radial' | 'hybrid' {
  switch (weaponClass) {
    case 'crown':
    case 'shield':
      return 'radial';
    case 'bow':
    case 'mace':
    case 'pickaxe':
    case 'axe':
    case 'scythe':
      return 'hybrid';
    default:
      return 'y';
  }
}

export const ARSENAL_PROFILES: ArsenalWeaponProfile[] = WEAPONS_SMP_REGISTRY.map(
  (weapon, index) => {
    const cfg = FRACTURE_PATTERN_CONFIGS[weapon.id] ?? FRACTURE_PATTERN_CONFIGS.weaving;
    return {
      weapon,
      fracture: {
        patternIndex: index,
        patternKey: cfg.patternKey,
        spreadRadius: cfg.spreadRadius,
        swirlTurns: cfg.swirlTurns,
        axialStretch: cfg.axialStretch,
        verticalLift: cfg.verticalLift,
        snappingSharpness: cfg.snappingSharpness,
        turbulenceFreq: cfg.turbulenceFreq,
      },
      lighting: deriveLightingForWeapon(weapon),
      shader: {
        effectKind: cfg.shaderKind,
        intensity: cfg.shaderIntensity,
        speed: cfg.shaderSpeed,
      },
      explodeAxis: deriveExplodeAxis(weapon.weaponClass),
      explodeMaxOffset:
        weapon.weaponClass === 'trident'
          ? 1.15
          : weapon.weaponClass === 'crown'
            ? 0.78
            : 0.95,
      recommendedViewportHeightRatio:
        weapon.weaponClass === 'crown' ? 0.48 : weapon.weaponClass === 'shield' ? 0.54 : 0.6,
    };
  },
);

export const ARSENAL_PROFILES_BY_ID: Record<string, ArsenalWeaponProfile> =
  Object.fromEntries(ARSENAL_PROFILES.map((p) => [p.weapon.id, p]));
