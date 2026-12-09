import type { RankedChapterDef } from '../../data/rankedSmpRegistry';
import { RANKED_CHAPTERS } from '../../data/rankedSmpRegistry';
import {
  clamp01,
  smoothRange,
  updateDampedScroll,
} from '../../scenes/hero/heroTimelineConfig';

export { clamp01, smoothRange, updateDampedScroll };

export interface RankedDirectorState {
  progress: number;
  activeChapterIndex: number;
  activeChapter: RankedChapterDef;
  arrivalWeight: number;
  arrivalSweep: number; // 0..1 directional reveal travel across logo
  t12: number; // Arrival -> Hierarchy
  weights: [number, number, number, number, number];
  t23: number; // Hierarchy (Shared #1 + Hammer) -> Hierarchy Hammer
  t34: number; // Hierarchy Hammer -> Diamond Spear
  t45: number; // Diamond Spear -> Dragon Egg
  conduitPulse: number;
}

export function computeRankedDirectorState(rawProgress: number): RankedDirectorState {
  const p = clamp01(rawProgress);

  const t12 = smoothRange(p, 0.085, 0.155);
  const t23 = smoothRange(p, 0.32, 0.4);
  const t34 = smoothRange(p, 0.635, 0.71);
  const t45 = smoothRange(p, 0.795, 0.87);

  const arrivalSweep = smoothRange(p, 0.0, 0.08);
  const arrivalWeight = clamp01(1 - t12);

  const weights: [number, number, number, number, number] = [
    arrivalWeight,
    clamp01(t12 * (1 - t23)),
    clamp01(t23 * (1 - t34)),
    clamp01(t34 * (1 - t45)),
    clamp01(t45),
  ];

  let activeChapterIndex = 0;
  for (let i = 0; i < RANKED_CHAPTERS.length; i++) {
    const ch = RANKED_CHAPTERS[i];
    if (p >= ch.start && (p < ch.end || i === RANKED_CHAPTERS.length - 1)) {
      activeChapterIndex = i;
      break;
    }
  }

  const seams = [
    [0.085, 0.155],
    [0.32, 0.4],
    [0.635, 0.71],
    [0.795, 0.87],
  ] as const;

  let conduitPulse = 0;
  for (const [a, b] of seams) {
    if (p > a && p < b) {
      conduitPulse = Math.max(
        conduitPulse,
        Math.sin(clamp01((p - a) / (b - a)) * Math.PI),
      );
    }
  }

  return {
    progress: p,
    activeChapterIndex,
    activeChapter: RANKED_CHAPTERS[activeChapterIndex],
    arrivalWeight,
    arrivalSweep,
    t12,
    weights,
    t23,
    t34,
    t45,
    conduitPulse,
  };
}
