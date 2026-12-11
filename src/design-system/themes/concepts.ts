import type { ConceptId, MotionPersonality } from '../../types/brand';

export interface ConceptTheme {
  id: ConceptId;
  name: string;
  code: string;
  tagline: string;
  visualDirection: string;
  palette: {
    primary: string;
    surface: string;
    accent: string;
    accentDeep: string;
    highlight: string;
  };
  materialProfile: {
    primaryFinish: string;
    secondaryFinish: string;
    lightingMood: string;
  };
  motionPersonality: MotionPersonality;
  geometryStyle: 'crystalline-distorted' | 'precision-geometric' | 'forged-blade';
  statusNote: string;
}

export const CONCEPT_THEMES: Record<ConceptId, ConceptTheme> = {
  corrupted: {
    id: 'corrupted',
    name: 'Corrupted SMP',
    code: '01',
    tagline: 'Fractured obsidian and crystalline violet tension.',
    visualDirection:
      'Deep violet light scattering across rough obsidian monoliths, distorted crystalline shards, and restrained subterranean illumination.',
    palette: {
      primary: '#080808',
      surface: '#110C18',
      accent: '#9B1DF5',
      accentDeep: '#4B0875',
      highlight: '#DEB0FA',
    },
    materialProfile: {
      primaryFinish: 'Matte Obsidian & Fractured Glass',
      secondaryFinish: 'Purple Crystal',
      lightingMood: 'Mysterious subterranean violet rim light',
    },
    motionPersonality: 'experimental',
    geometryStyle: 'crystalline-distorted',
    statusNote: 'Interactive Watt Engine, Corruption Archive, and Altar schematic active.',
  },
  ranked: {
    id: 'ranked',
    name: 'Ranked SMP',
    code: '02',
    tagline: 'Precision metallic silver, sovereign hierarchy, and trophy gold.',
    visualDirection:
      'High-contrast dark steel architecture anchored by brushed metallic silver, ivory planes, and official gold calibration.',
    palette: {
      primary: '#080808',
      surface: '#13151B',
      accent: '#E2E6EF',
      accentDeep: '#7A8291',
      highlight: '#F2BC45',
    },
    materialProfile: {
      primaryFinish: 'Brushed Metallic Silver & Steel',
      secondaryFinish: 'Championship Gold',
      lightingMood: 'Crisp studio key lighting with sharp specular falloff',
    },
    motionPersonality: 'competitive',
    geometryStyle: 'precision-geometric',
    statusNote: 'Interactive 30-rank hierarchy, Hierarchy Hammer, Diamond Spear, and Dragon Egg showcase active.',
  },
  weapons: {
    id: 'weapons',
    name: 'Weapons SMP',
    code: '03',
    tagline: 'Forged metallic blades with restrained amber restraint.',
    visualDirection:
      'Precision metallic silver blades, dark forged steel hilts, and focused amber accents across sculptural geometry.',
    palette: {
      primary: '#08080A',
      surface: '#121216',
      accent: '#E0A45B',
      accentDeep: '#7A5628',
      highlight: '#F3ECE0',
    },
    materialProfile: {
      primaryFinish: 'Brushed Metallic Silver Blades',
      secondaryFinish: 'Dark Steel & Restrained Amber',
      lightingMood: 'Low-angle restrained amber edge light against cold steel',
    },
    motionPersonality: 'competitive',
    geometryStyle: 'forged-blade',
    statusNote:
      'Interactive ARSENAL X spatial exhibition, 33-weapon curved archive, Reality Fracture transitions, and exploded inspection active.',
  },
};

export const CONCEPT_LIST: ConceptTheme[] = [
  CONCEPT_THEMES.corrupted,
  CONCEPT_THEMES.ranked,
  CONCEPT_THEMES.weapons,
];
