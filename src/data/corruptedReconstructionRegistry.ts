import { CORRUPTION_ENTRIES, type CorruptionChoreographyKind } from './corruptionRegistry';
import { WEAPON_ARSENAL_REGISTRY, type EmbeddedWeaponEntry } from './weaponArsenalRegistry';

export interface CorruptionReconstructionSpec {
  id: CorruptionChoreographyKind;
  name: string;
  epithet: string;
  iconPath: string;
  iconSize: 24;
  accentHex: string;
  secondaryHex: string;
  glowHex: string;
  atmosphereSummary: string;
  verifiedMechanics: {
    activationCommand: '/ability1';
    cooldown: string;
    duration?: string;
    configuredParams: string[];
    passiveNote: string;
    negativesNote: string;
    configurationDisclaimer: string;
  };
}

const RECONSTRUCTION_ACCENTS: Record<
  CorruptionChoreographyKind,
  { accent: string; secondary: string; glow: string; summary: string }
> = {
  clown: {
    accent: '#DC3545',
    secondary: '#7C1938',
    glow: '#FF6B7B',
    summary: 'Chaos theater prism distortion and crimson pulse.',
  },
  darkness: {
    accent: '#8E849C',
    secondary: '#1D1824',
    glow: '#B5A9C4',
    summary: 'Light-absorbing obsidian veil and blinding eclipse.',
  },
  ender: {
    accent: '#9D4EDD',
    secondary: '#43159E',
    glow: '#C77DFF',
    summary: 'Violet dimensional rift compression and burst pressure.',
  },
  breeze: {
    accent: '#8CD9BE',
    secondary: '#264F49',
    glow: '#BCEEE0',
    summary: 'High-velocity wind currents and sustained updrafts.',
  },
  fire: {
    accent: '#FF642E',
    secondary: '#8C1D0B',
    glow: '#FFA270',
    summary: 'Thermal ember ignition and volcanic multiplier.',
  },
  velocity: {
    accent: '#38BDF8',
    secondary: '#12466E',
    glow: '#BAE6FD',
    summary: 'Sharp directional acceleration and kinetic impulse.',
  },
  health: {
    accent: '#E84C68',
    secondary: '#6B1328',
    glow: '#FF8DA1',
    summary: 'Sustained crimson vitality window and resonance.',
  },
  invin: {
    accent: '#E6BB55',
    secondary: '#2B4C7E',
    glow: '#FBE094',
    summary: 'Brief gilded invulnerability window under combat focus.',
  },
  ocean: {
    accent: '#287DD9',
    secondary: '#0B3A5E',
    glow: '#6EB4FF',
    summary: 'Deep-current amplification and prolonged abyssal duration.',
  },
};

export const CORRUPTION_RECONSTRUCTIONS: CorruptionReconstructionSpec[] =
  CORRUPTION_ENTRIES.map((entry) => {
    const palette = RECONSTRUCTION_ACCENTS[entry.id];
    return {
      id: entry.id,
      name: entry.name,
      epithet: entry.epithet,
      iconPath: entry.iconPath,
      iconSize: 24,
      accentHex: palette.accent,
      secondaryHex: palette.secondary,
      glowHex: palette.glow,
      atmosphereSummary: palette.summary,
      verifiedMechanics: entry.verifiedMechanics,
    };
  });

export interface WeaponReconstructionSpec extends EmbeddedWeaponEntry {
  verifiedIdentity: string;
}

export const WEAPON_RECONSTRUCTIONS: WeaponReconstructionSpec[] =
  WEAPON_ARSENAL_REGISTRY.weapons.map((w) => ({
    ...w,
    verifiedIdentity:
      w.id === 'heavy_dagger'
        ? 'Close-quarters mythical armament bound to Iron Sword base.'
        : w.id === 'heavy_blade'
          ? 'Mythical greatsword bound to Netherite Sword base.'
          : 'Mythical impact weapon bound to Mace base.',
  }));
