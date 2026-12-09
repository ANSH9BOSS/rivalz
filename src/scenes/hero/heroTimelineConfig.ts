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
  WORD_STEP: 0.06,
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

export interface HeroSequenceChapter {
  id: 'identity' | 'introduction' | 'concepts' | 'joining';
  chapter: string;
  label: string;
  start: number;
  end: number;
  targetProgress: number;
}

export const HERO_SEQUENCE_CHAPTERS: readonly HeroSequenceChapter[] = [
  {
    id: 'identity',
    chapter: '01',
    label: 'Identity',
    start: 0.0,
    end: 0.3,
    targetProgress: 0.12,
  },
  {
    id: 'introduction',
    chapter: '02',
    label: 'Intro',
    start: 0.3,
    end: 0.48,
    targetProgress: 0.39,
  },
  {
    id: 'concepts',
    chapter: '03',
    label: 'Concepts',
    start: 0.48,
    end: 0.8,
    targetProgress: 0.64,
  },
  {
    id: 'joining',
    chapter: '04',
    label: 'Join',
    start: 0.8,
    end: 1.0,
    targetProgress: 0.96,
  },
] as const;

export const HERO_TIMELINE_CONFIG = {
  persistentStage: true,
  standaloneContentSections: false,
  background: '#050507',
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
      centerProgress: 0.06,
    },
    {
      index: 2,
      chapter: '03',
      text: 'RIVALS.',
      centerProgress: 0.12,
      accentWord: 'RIVALS.',
    },
    {
      index: 3,
      chapter: '04',
      text: 'NO LIMITS.',
      centerProgress: 0.18,
      accentWord: 'LIMITS.',
    },
    {
      index: 4,
      chapter: '05',
      text: 'YOUR LEGACY.',
      centerProgress: 0.24,
      accentWord: 'LEGACY.',
    },
  ] as readonly HeroWordConfig[],
  typographyExit: {
    start: 0.25,
    end: 0.315,
  },
  introduction: {
    enterStart: 0.275,
    enterEnd: 0.33,
    exitStart: 0.445,
    exitEnd: 0.495,
  },
  concepts: {
    enterStart: 0.475,
    enterEnd: 0.53,
    exitStart: 0.76,
    exitEnd: 0.815,
  },
  joining: {
    enterStart: 0.79,
    enterEnd: 0.855,
    ctaStart: 0.81,
    ctaEnd: 0.88,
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
 * centered at each 0.06 checkpoint inside Sequence 01 (0.00 .. 0.30).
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
  activeSequenceId: HeroSequenceChapter['id'];
  typographyExitProgress: number;
  typographyOpacity: number;
  sinkAmount: number;
  logoScale: number;
  logoOffsetRatio: number; // -1 (left) .. 0 (center) .. +1 (right)
  logoDepthRecede: number; // 0 foreground -> 1 recessed during Concept Exhibition
  logoRimIntensity: number;
  // Sequence 02: Introduction
  firstPanelProgress: number;
  firstPanelExitProgress: number;
  firstPanelOpacity: number;
  // Sequence 03: Concept Exhibition
  conceptsEnterProgress: number;
  conceptsExitProgress: number;
  conceptsOpacity: number;
  // Sequence 04: Joining
  secondPanelProgress: number;
  secondPanelOpacity: number;
  ctaProgress: number;
  ctaOpacity: number;
  cameraYawBias: number;
  captionPhase: 'opening' | 'pillars';
  captionText: string;
}

export function computeHeroTimelineState(rawProgress: number): HeroTimelineState {
  const p = clamp01(rawProgress);
  const { typographyExit, introduction, concepts, joining } =
    HERO_TIMELINE_CONFIG;

  const wordTrackIndex = computeWordTrackIndex(p);

  // Active sequence index 0..3 matching 4-chapter structure
  let activeChapterIndex = 0;
  for (let i = 0; i < HERO_SEQUENCE_CHAPTERS.length; i++) {
    const seq = HERO_SEQUENCE_CHAPTERS[i];
    if (p >= seq.start && (p < seq.end || i === HERO_SEQUENCE_CHAPTERS.length - 1)) {
      activeChapterIndex = i;
      break;
    }
  }
  const activeSequenceId = HERO_SEQUENCE_CHAPTERS[activeChapterIndex].id;

  const typographyExitProgress = smoothRange(p, typographyExit.start, typographyExit.end);
  const typographyOpacity = 1 - typographyExitProgress;
  const sinkAmount = typographyExitProgress * 4.4;

  // Introduction shifts logo right cleanly, Concepts pushes logo into depth, Joining restores it left-foreground
  const introLogoRight = smoothRange(p, 0.285, 0.36);
  const conceptRecedeIn = smoothRange(p, 0.46, 0.54);
  const conceptRecedeOut = smoothRange(p, 0.78, 0.86);
  const logoDepthRecede = clamp01(conceptRecedeIn * (1 - conceptRecedeOut));

  const joiningLogoLeft = smoothRange(p, 0.79, 0.87);
  const logoOffsetRatio =
    introLogoRight * (1 - conceptRecedeIn) - joiningLogoLeft * 0.92;

  // Subtle monumental scale boost in intro & joining; recedes deeply during concept exhibition
  const introScaleBoost = smoothRange(p, 0.27, 0.35) * (1 - conceptRecedeIn);
  const joinScaleBoost = joiningLogoLeft;
  const logoScale =
    1.0 +
    0.16 * introScaleBoost +
    0.18 * joinScaleBoost -
    0.72 * logoDepthRecede;

  const rimPeak =
    smoothRange(p, 0.26, 0.35) * (1 - logoDepthRecede * 0.75) +
    joiningLogoLeft * 0.4;
  const logoRimIntensity = (1.0 + rimPeak * 0.55) * (1 - logoDepthRecede * 0.58);

  // Sequence 02: Introduction panel
  const firstPanelProgress = smoothRange(p, introduction.enterStart, introduction.enterEnd);
  const firstPanelExitProgress = smoothRange(p, introduction.exitStart, introduction.exitEnd);
  const firstPanelOpacity = clamp01(firstPanelProgress * (1 - firstPanelExitProgress));

  // Sequence 03: Concept Exhibition
  const conceptsEnterProgress = smoothRange(p, concepts.enterStart, concepts.enterEnd);
  const conceptsExitProgress = smoothRange(p, concepts.exitStart, concepts.exitEnd);
  const conceptsOpacity = clamp01(conceptsEnterProgress * (1 - conceptsExitProgress));

  // Sequence 04: Joining
  const secondPanelProgress = smoothRange(p, joining.enterStart, joining.enterEnd);
  const secondPanelOpacity = secondPanelProgress;
  const ctaProgress = smoothRange(p, joining.ctaStart, joining.ctaEnd);
  const ctaOpacity = ctaProgress;

  // Subtle camera perspective swing across sequences
  const cameraYawBias =
    introLogoRight * (1 - conceptRecedeIn) * -0.14 +
    conceptsOpacity * 0.08 +
    joiningLogoLeft * 0.14;

  const captionPhase = p >= 0.48 ? 'pillars' : 'opening';
  const captionText =
    activeSequenceId === 'concepts'
      ? 'THREE CONCEPTS · ONE WORLD OF RIVALRY.'
      : activeSequenceId === 'joining'
        ? 'BUILT FOR RIVALS.'
        : activeSequenceId === 'introduction'
          ? 'SEMI-PRIVATE COMPETITIVE SURVIVAL.'
          : 'BUILT FOR RIVALS.';

  return {
    progress: p,
    wordTrackIndex,
    activeChapterIndex,
    activeSequenceId,
    typographyExitProgress,
    typographyOpacity,
    sinkAmount,
    logoScale,
    logoOffsetRatio,
    logoDepthRecede,
    logoRimIntensity,
    firstPanelProgress,
    firstPanelExitProgress,
    firstPanelOpacity,
    conceptsEnterProgress,
    conceptsExitProgress,
    conceptsOpacity,
    secondPanelProgress,
    secondPanelOpacity,
    ctaProgress,
    ctaOpacity,
    cameraYawBias,
    captionPhase,
    captionText,
  };
}
