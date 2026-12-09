import { clamp01, smoothRange, updateDampedScroll } from '../../scenes/hero/heroTimelineConfig';

export { clamp01, smoothRange, updateDampedScroll };

export interface CorruptedChamberDef {
  id: 'corruptions' | 'watts' | 'arsenal' | 'rebirth';
  chapter: string;
  label: string;
  accentHex: string;
  targetProgress: number;
  start: number;
  end: number;
}

export const CORRUPTED_CHAMBERS: readonly CorruptedChamberDef[] = [
  {
    id: 'corruptions',
    chapter: '01',
    label: 'Corruptions',
    accentHex: '#9D4EDD',
    targetProgress: 0.0,
    start: 0.0,
    end: 0.28,
  },
  {
    id: 'watts',
    chapter: '02',
    label: 'Watts',
    accentHex: '#873CFF',
    targetProgress: 0.41,
    start: 0.28,
    end: 0.56,
  },
  {
    id: 'arsenal',
    chapter: '03',
    label: 'Arsenal',
    accentHex: '#A855F7',
    targetProgress: 0.68,
    start: 0.56,
    end: 0.82,
  },
  {
    id: 'rebirth',
    chapter: '04',
    label: 'Rebirth',
    accentHex: '#EAB308',
    targetProgress: 0.94,
    start: 0.82,
    end: 1.0,
  },
] as const;

export interface ChamberMorphSignal {
  enter: number; // 0 -> 1 arriving
  exit: number;  // 0 -> 1 receding
}

export interface CorruptedDirectorState {
  progress: number;
  activeChapterIndex: number;
  activeChamber: CorruptedChamberDef;
  // Chamber stage weights [0..1]
  corruptionsWeight: number;
  wattsWeight: number;
  arsenalWeight: number;
  rebirthWeight: number;
  // Physical transition morph values for Three.js rigs
  archiveExit: number;
  wattEnter: number;
  wattExit: number;
  arsenalEnter: number;
  arsenalExit: number;
  rebirthEnter: number;
  // Conduit transfer pulse between chambers
  transitionConduitPulse: number;
}

export function computeCorruptedDirectorState(rawProgress: number): CorruptedDirectorState {
  const p = clamp01(rawProgress);

  // Transition 01 -> 02 (0.21 .. 0.34)
  const archiveExit = smoothRange(p, 0.21, 0.28);
  const wattEnter = smoothRange(p, 0.26, 0.34);

  // Transition 02 -> 03 (0.49 .. 0.62)
  const wattExit = smoothRange(p, 0.49, 0.56);
  const arsenalEnter = smoothRange(p, 0.54, 0.62);

  // Transition 03 -> 04 (0.76 .. 0.89)
  const arsenalExit = smoothRange(p, 0.76, 0.83);
  const rebirthEnter = smoothRange(p, 0.81, 0.89);

  const corruptionsWeight = clamp01(1 - archiveExit);
  const wattsWeight = clamp01(wattEnter * (1 - wattExit));
  const arsenalWeight = clamp01(arsenalEnter * (1 - arsenalExit));
  const rebirthWeight = clamp01(rebirthEnter);

  // Active chapter strictly follows weighted dominance / anchor bands
  let activeChapterIndex = 0;
  for (let i = 0; i < CORRUPTED_CHAMBERS.length; i++) {
    const ch = CORRUPTED_CHAMBERS[i];
    if (p >= ch.start && (p < ch.end || i === CORRUPTED_CHAMBERS.length - 1)) {
      activeChapterIndex = i;
      break;
    }
  }

  // Energy pulse peaking strictly across transition seams
  const pulse12 = Math.sin(clamp01((p - 0.21) / 0.13) * Math.PI);
  const pulse23 = Math.sin(clamp01((p - 0.49) / 0.13) * Math.PI);
  const pulse34 = Math.sin(clamp01((p - 0.76) / 0.13) * Math.PI);
  const transitionConduitPulse = Math.max(
    p > 0.21 && p < 0.34 ? pulse12 : 0,
    p > 0.49 && p < 0.62 ? pulse23 : 0,
    p > 0.76 && p < 0.89 ? pulse34 : 0,
  );

  return {
    progress: p,
    activeChapterIndex,
    activeChamber: CORRUPTED_CHAMBERS[activeChapterIndex],
    corruptionsWeight,
    wattsWeight,
    arsenalWeight,
    rebirthWeight,
    archiveExit,
    wattEnter,
    wattExit,
    arsenalEnter,
    arsenalExit,
    rebirthEnter,
    transitionConduitPulse,
  };
}
