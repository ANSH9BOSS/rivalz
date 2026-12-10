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
    tagline: 'Precision steel, ivory restraint, and gold calibration.',
    visualDirection:
      'High-contrast monochrome architecture anchored by polished silver, ivory planes, and restrained metallic gold accents.',
    palette: {
      primary: '#080808',
      surface: '#131315',
      accent: '#D4B872',
      accentDeep: '#6B5B34',
      highlight: '#F5F5F5',
    },
    materialProfile: {
      primaryFinish: 'Brushed Silver & Ivory Ceramic',
      secondaryFinish: 'Restrained Gold',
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
    tagline: 'Dark forged steel under low ember light.',
    visualDirection:
      'Heavy dark-forged metallic planes, brushed carbon bevels, and focused crimson ember highlights across sculptural geometry.',
    palette: {
      primary: '#080808',
      surface: '#161010',
      accent: '#D94136',
      accentDeep: '#6E1A14',
      highlight: '#F08A7E',
    },
    materialProfile: {
      primaryFinish: 'Dark Forged Steel',
      secondaryFinish: 'Brushed Carbon & Crimson',
      lightingMood: 'Low-angle ember under-lighting against cold steel',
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
