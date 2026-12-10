import { clamp01, smoothRange, updateDampedScroll } from '../../scenes/hero/heroTimelineConfig';

export { clamp01, smoothRange, updateDampedScroll };

export interface CorruptedChamberDef {
  id: 'corruptions' | 'arsenal' | 'rebirth';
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
    end: 0.36,
  },
  {
    id: 'arsenal',
    chapter: '02',
    label: 'Arsenal',
    accentHex: '#A855F7',
    targetProgress: 0.52,
    start: 0.36,
    end: 0.7,
  },
  {
    id: 'rebirth',
    chapter: '03',
    label: 'Rebirth',
    accentHex: '#EAB308',
    targetProgress: 0.9,
    start: 0.7,
    end: 1.0,
  },
] as const;

export interface ChamberMorphSignal {
  enter: number; // 0 -> 1 arriving
  exit: number; // 0 -> 1 receding
}

export interface CorruptedDirectorState {
  progress: number;
  activeChapterIndex: number;
  activeChamber: CorruptedChamberDef;
  // Chamber stage weights [0..1]
  corruptionsWeight: number;
  arsenalWeight: number;
  rebirthWeight: number;
  // Physical transition morph values for Three.js rigs
  archiveExit: number;
  arsenalEnter: number;
  arsenalExit: number;
  rebirthEnter: number;
  // Conduit transfer pulse between chambers
  transitionConduitPulse: number;
}

export function computeCorruptedDirectorState(
  rawProgress: number,
): CorruptedDirectorState {
  const p = clamp01(rawProgress);

  // Transition 01 (Unified Corruptions & Watt) -> 02 (Arsenal) (0.28 .. 0.42)
  const archiveExit = smoothRange(p, 0.28, 0.36);
  const arsenalEnter = smoothRange(p, 0.33, 0.42);

  // Transition 02 (Arsenal) -> 03 (Rebirth) (0.64 .. 0.76)
  const arsenalExit = smoothRange(p, 0.64, 0.71);
  const rebirthEnter = smoothRange(p, 0.69, 0.77);

  const corruptionsWeight = clamp01(1 - archiveExit);
  const arsenalWeight = clamp01(arsenalEnter * (1 - arsenalExit));
  const rebirthWeight = clamp01(rebirthEnter);

  let activeChapterIndex = 0;
  for (let i = 0; i < CORRUPTED_CHAMBERS.length; i++) {
    const ch = CORRUPTED_CHAMBERS[i];
    if (p >= ch.start && (p < ch.end || i === CORRUPTED_CHAMBERS.length - 1)) {
      activeChapterIndex = i;
      break;
    }
  }

  const pulse12 = Math.sin(clamp01((p - 0.28) / 0.14) * Math.PI);
  const pulse23 = Math.sin(clamp01((p - 0.64) / 0.13) * Math.PI);
  const transitionConduitPulse = Math.max(
    p > 0.28 && p < 0.42 ? pulse12 : 0,
    p > 0.64 && p < 0.77 ? pulse23 : 0,
  );

  return {
    progress: p,
    activeChapterIndex,
    activeChamber: CORRUPTED_CHAMBERS[activeChapterIndex],
    corruptionsWeight,
    arsenalWeight,
    rebirthWeight,
    archiveExit,
    arsenalEnter,
    arsenalExit,
    rebirthEnter,
    transitionConduitPulse,
  };
}
