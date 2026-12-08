export const HERO_COLORS = {
  obsidianBlack: '#050507',
  deepVoid: '#0B0910',
  plumGlow: '#170B26',
  crispWhite: '#F5F2F8',
  mutedGrey: '#8E8899',
  rivalzPurple: '#932EFF',
  softViolet: '#B57BFF',
} as const;

export const HERO_RIBBON_CONFIG = {
  GAP: 3.4,
  RADIUS: 9.0,
  CAMERA: 11.0,
  FOCAL: 8.14,
  SEGMENTS: 56,
  WORD_STEP: 0.14,
  ATLAS_WIDTH: 4096,
  ATLAS_ROW_HEIGHT: 512,
  FONT_SIZE: 440,
  LETTER_SPACING: 8,
  RIBBON_HEIGHT: 1.26,
} as const;

export const LOGO_MOTION_CONFIG = {
  bobAmplitude: 0.018,
  bobFrequency: 0.8,
  pointerInfluence: {
    x: 0.08,
    y: 0.05,
    z: 0.02,
    pitch: 0.04,
    yaw: 0.05,
  },
  idleRollAmplitude: 0.03,
  scrollRollAmplitude: 0.06,
  panelSideOffset: 0.34,
} as const;

export interface HeroWordConfig {
  index: number;
  chapter: string;
  text: string;
  centerProgress: number;
  accentWord?: string;
}

export const HERO_TIMELINE_CONFIG = {
  words: [
    {
      index: 0,
      chapter: '01',
      text: 'RIVALZ',
      centerProgress: 0.0,
      accentWord: 'RIVALZ',
    },
    {
      index: 1,
      chapter: '02',
      text: 'BUILT FOR',
      centerProgress: 0.14,
    },
    {
      index: 2,
      chapter: '03',
      text: 'RIVALS.',
      centerProgress: 0.28,
      accentWord: 'RIVALS.',
    },
    {
      index: 3,
      chapter: '04',
      text: 'NO LIMITS.',
      centerProgress: 0.42,
      accentWord: 'LIMITS.',
    },
    {
      index: 4,
      chapter: '05',
      text: 'YOUR LEGACY.',
      centerProgress: 0.56,
      accentWord: 'LEGACY.',
    },
  ] as readonly HeroWordConfig[],
  typographyExit: {
    start: 0.575,
    end: 0.665,
  },
  logoGrowth: {
    start: 0.64,
    end: 0.78,
    scaleFrom: 1.0,
    scaleTo: 1.3,
  },
  firstPanel: {
    enterStart: 0.72,
    enterEnd: 0.77,
    exitStart: 0.84,
    exitEnd: 0.88,
  },
  secondPanel: {
    enterStart: 0.9,
    enterEnd: 0.95,
  },
  finalCTA: {
    enterStart: 0.95,
    enterEnd: 1.0,
  },
} as const;

export function clamp01(value: number): number {
  if (!Number.isFinite(value)) return 0;
  return value < 0 ? 0 : value > 1 ? 1 : value;
}

/** Quintic smootherstep for magnetic scroll dwell plateaus and organic acceleration */
export function smootherstep(x: number): number {
  const t = clamp01(x);
  return t * t * t * (t * (t * 6 - 15) + 10);
}

export function rangeProgress(value: number, start: number, end: number): number {
  if (end <= start) return value >= end ? 1 : 0;
  return clamp01((value - start) / (end - start));
}

export function smoothRange(value: number, start: number, end: number): number {
  return smootherstep(rangeProgress(value, start, end));
}

/** Frame-rate independent exponential damping synchronized cleanly across refresh rates */
export function updateDampedScroll(
  current: number,
  target: number,
  deltaSeconds: number,
  lambda = 6.32,
): number {
  const dt = Math.max(0, Math.min(deltaSeconds, 0.08));
  const factor = 1 - Math.exp(-lambda * dt);
  return current + (target - current) * factor;
}

/**
 * Computes continuous word track coordinate [0..4+] with quintic smootherstep dwell
 * centered at each 0.14 checkpoint (0.00, 0.14, 0.28, 0.42, 0.56).
 */
export function computeWordTrackIndex(progress: number): number {
  const p = clamp01(progress);
  const step = HERO_RIBBON_CONFIG.WORD_STEP;
  const maxIdx = HERO_TIMELINE_CONFIG.words.length - 1;
  const maxWordProgress = maxIdx * step;

  if (p <= 0) return 0;
  if (p >= maxWordProgress) {
    return maxIdx + ((p - maxWordProgress) / step) * 0.65;
  }

  const slot = Math.min(maxIdx - 1, Math.floor(p / step));
  const local = (p - slot * step) / step;
  return slot + smootherstep(local);
}

export interface HeroTimelineState {
  progress: number;
  wordTrackIndex: number;
  activeChapterIndex: number;
  typographyExitProgress: number;
  typographyOpacity: number;
  sinkAmount: number;
  logoScale: number;
  logoOffsetRatio: number; // -1 (left) .. 0 (center) .. +1 (right)
  logoRimIntensity: number;
  firstPanelProgress: number;
  firstPanelExitProgress: number;
  firstPanelOpacity: number;
  secondPanelProgress: number;
  secondPanelOpacity: number;
  ctaProgress: number;
  ctaOpacity: number;
  captionPhase: 'opening' | 'pillars';
  captionText: string;
}

export function computeHeroTimelineState(rawProgress: number): HeroTimelineState {
  const p = clamp01(rawProgress);
  const { words, typographyExit, logoGrowth, firstPanel, secondPanel, finalCTA } =
    HERO_TIMELINE_CONFIG;

  const wordTrackIndex = computeWordTrackIndex(p);

  // Closest chapter index among 0..4
  let activeChapterIndex = 0;
  let bestDist = Infinity;
  for (let i = 0; i < words.length; i++) {
    const dist = Math.abs(p - words[i].centerProgress);
    if (dist < bestDist) {
      bestDist = dist;
      activeChapterIndex = i;
    }
  }

  const typographyExitProgress = smoothRange(p, typographyExit.start, typographyExit.end);
  const typographyOpacity = 1 - typographyExitProgress;
  const sinkAmount = typographyExitProgress * 4.25;

  const growthMix = smoothRange(p, logoGrowth.start, logoGrowth.end);
  const logoScale =
    logoGrowth.scaleFrom + (logoGrowth.scaleTo - logoGrowth.scaleFrom) * growthMix;

  // Phase Three: shift right cleanly during 0.70..0.77 -> Phase Four: sweep left across 0.84..0.92
  const shiftRight = smoothRange(p, 0.7, 0.77);
  const shiftRightToLeft = smoothRange(p, 0.84, 0.92);
  const logoOffsetRatio = shiftRight * (1 - 2 * shiftRightToLeft);

  // Phase Two intensifies obsidian rim energy slightly before settling for editorial readability
  const rimPeak =
    smoothRange(p, 0.56, 0.67) * (1 - 0.35 * smoothRange(p, 0.74, 0.9));
  const logoRimIntensity = 1.0 + rimPeak * 0.65;

  const firstEnter = smoothRange(p, firstPanel.enterStart, firstPanel.enterEnd);
  const firstExit = smoothRange(p, firstPanel.exitStart, firstPanel.exitEnd);
  const firstPanelProgress = firstEnter;
  const firstPanelExitProgress = firstExit;
  const firstPanelOpacity = clamp01(firstEnter * (1 - firstExit));

  const secondEnter = smoothRange(p, secondPanel.enterStart, secondPanel.enterEnd);
  const secondPanelProgress = secondEnter;
  const secondPanelOpacity = secondEnter;

  const ctaProgress = smoothRange(p, finalCTA.enterStart, finalCTA.enterEnd);
  const ctaOpacity = ctaProgress;

  const captionPhase = p >= 0.7 ? 'pillars' : 'opening';
  const captionText =
    captionPhase === 'pillars'
      ? 'THREE CONCEPTS. ONE WORLD OF RIVALRY.'
      : 'BUILT FOR RIVALS.';

  return {
    progress: p,
    wordTrackIndex,
    activeChapterIndex,
    typographyExitProgress,
    typographyOpacity,
    sinkAmount,
    logoScale,
    logoOffsetRatio,
    logoRimIntensity,
    firstPanelProgress,
    firstPanelExitProgress,
    firstPanelOpacity,
    secondPanelProgress,
    secondPanelOpacity,
    ctaProgress,
    ctaOpacity,
    captionPhase,
    captionText,
  };
}
