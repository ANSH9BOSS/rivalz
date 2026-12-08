import * as THREE from 'three';
import {
  HERO_COLORS,
  HERO_RIBBON_CONFIG,
  HERO_TIMELINE_CONFIG,
} from './heroTimelineConfig';

export interface HeroWordAtlasMetric {
  index: number;
  text: string;
  wordLength: number;
  aspectRatio: number;
  trackOffset: number;
  uMin: number;
  uMax: number;
  vMin: number;
  vMax: number;
}

export interface HeroTypographyAtlas {
  texture: THREE.CanvasTexture;
  words: HeroWordAtlasMetric[];
  dispose: () => void;
}

export async function waitForAntonFont(): Promise<void> {
  if (typeof document === 'undefined' || !document.fonts) return;
  try {
    await Promise.race([
      Promise.all([
        document.fonts.load(`400 120px "Anton"`),
        document.fonts.ready,
      ]),
      new Promise<void>((resolve) => window.setTimeout(resolve, 1400)),
    ]);
  } catch {
    // Proceed cleanly using fallback condensed geometric font if blocked offline
  }
}

function measureTrackedTextWidth(
  ctx: CanvasRenderingContext2D,
  text: string,
  letterSpacingPx: number,
): number {
  let total = 0;
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    total += ctx.measureText(ch).width;
    if (i < text.length - 1) total += letterSpacingPx;
  }
  return total;
}

function drawTrackedStyledRow(
  ctx: CanvasRenderingContext2D,
  text: string,
  accentWord: string | undefined,
  centerX: number,
  centerY: number,
  letterSpacingPx: number,
  baseColor: string,
  accentColor: string,
): number {
  const totalWidth = measureTrackedTextWidth(ctx, text, letterSpacingPx);
  let cursorX = centerX - totalWidth / 2;

  const accentStart = accentWord ? text.indexOf(accentWord) : -1;
  const accentEnd = accentStart >= 0 && accentWord ? accentStart + accentWord.length : -1;

  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    const chWidth = ctx.measureText(ch).width;
    const isAccent = i >= accentStart && i < accentEnd;

    ctx.fillStyle = isAccent ? accentColor : baseColor;
    ctx.shadowColor = isAccent
      ? 'rgba(147, 46, 255, 0.35)'
      : 'rgba(11, 9, 16, 0.65)';
    ctx.shadowBlur = isAccent ? 18 : 8;
    ctx.fillText(ch, cursorX, centerY);

    cursorX += chWidth + letterSpacingPx;
  }

  return totalWidth;
}

/**
 * Generates one high-resolution GPU Canvas 2D texture atlas containing all Hero
 * display statements stacked vertically. Clamps cleanly to GPU maxTextureSize.
 */
export function buildHeroTypographyAtlas(
  maxTextureSize = 4096,
  maxAnisotropy = 8,
): HeroTypographyAtlas {
  const wordDefs = HERO_TIMELINE_CONFIG.words;
  const numRows = wordDefs.length;

  const rawWidth = HERO_RIBBON_CONFIG.ATLAS_WIDTH;
  const rawRowH = HERO_RIBBON_CONFIG.ATLAS_ROW_HEIGHT;
  const rawHeight = numRows * rawRowH;

  const scale = Math.min(
    1,
    maxTextureSize / rawWidth,
    maxTextureSize / rawHeight,
  );

  const width = Math.max(1024, Math.floor(rawWidth * scale));
  const rowHeight = Math.max(128, Math.floor(rawRowH * scale));
  const height = rowHeight * numRows;
  const fontSize = Math.round(HERO_RIBBON_CONFIG.FONT_SIZE * scale);
  const letterSpacing = Math.round(HERO_RIBBON_CONFIG.LETTER_SPACING * scale);

  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');

  const words: HeroWordAtlasMetric[] = [];

  if (ctx) {
    ctx.clearRect(0, 0, width, height);
    ctx.textBaseline = 'middle';
    ctx.textAlign = 'left';

    const fontFamily = `"Anton", "Antonio", "Barlow Condensed", "Impact", sans-serif`;
    ctx.font = `400 ${fontSize}px ${fontFamily}`;

    const horizontalPad = Math.max(96, Math.round(width * 0.045));
    const maxDrawWidth = width - horizontalPad * 2;

    for (let i = 0; i < wordDefs.length; i++) {
      const def = wordDefs[i];
      ctx.font = `400 ${fontSize}px ${fontFamily}`;

      let activeSpacing = letterSpacing;
      let measured = measureTrackedTextWidth(ctx, def.text, activeSpacing);
      let activeFontSize = fontSize;

      // Shrink proportionally only if a long statement exceeds usable atlas width
      if (measured > maxDrawWidth) {
        const fit = maxDrawWidth / measured;
        activeFontSize = Math.floor(fontSize * fit);
        activeSpacing = Math.max(2, Math.floor(letterSpacing * fit));
        ctx.font = `400 ${activeFontSize}px ${fontFamily}`;
        measured = measureTrackedTextWidth(ctx, def.text, activeSpacing);
      }

      const rowCenterY = i * rowHeight + rowHeight * 0.525;
      const drawnWidth = drawTrackedStyledRow(
        ctx,
        def.text,
        def.accentWord,
        width / 2,
        rowCenterY,
        activeSpacing,
        HERO_COLORS.crispWhite,
        HERO_COLORS.softViolet,
      );

      // Trim tight UV bounds around rendered characters + feather margin so adjacent words stay distinct
      const bleedX = Math.max(24, Math.round(width * 0.012));
      const usedHalfW = Math.min(width / 2, drawnWidth / 2 + bleedX);
      const uMin = Math.max(0, (width / 2 - usedHalfW) / width);
      const uMax = Math.min(1, (width / 2 + usedHalfW) / width);

      // Canvas Y=0 is top; Three.js Texture flipY=true maps V=1 to top of Canvas
      const rowTopCanvas = i * rowHeight + 8;
      const rowBottomCanvas = (i + 1) * rowHeight - 8;
      const vMax = 1 - rowTopCanvas / height;
      const vMin = 1 - rowBottomCanvas / height;

      const pixelSpanW = (uMax - uMin) * width;
      const pixelSpanH = (vMax - vMin) * height;
      const aspectRatio = pixelSpanW / Math.max(1, pixelSpanH);
      const wordLength = Math.max(
        2.1,
        HERO_RIBBON_CONFIG.RIBBON_HEIGHT * aspectRatio,
      );

      let trackOffset = 0;
      if (i > 0) {
        const prev = words[i - 1];
        const minNonOverlapGap = (prev.wordLength + wordLength) * 0.5 + 0.7;
        trackOffset = prev.trackOffset + Math.max(HERO_RIBBON_CONFIG.GAP, minNonOverlapGap);
      }

      words.push({
        index: def.index,
        text: def.text,
        wordLength,
        aspectRatio,
        trackOffset,
        uMin,
        uMax,
        vMin,
        vMax,
      });
    }
  }

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.generateMipmaps = true;
  texture.minFilter = THREE.LinearMipmapLinearFilter;
  texture.magFilter = THREE.LinearFilter;
  texture.wrapS = THREE.ClampToEdgeWrapping;
  texture.wrapT = THREE.ClampToEdgeWrapping;
  texture.anisotropy = Math.max(1, Math.min(maxAnisotropy, 16));
  texture.needsUpdate = true;

  return {
    texture,
    words,
    dispose: () => {
      texture.dispose();
    },
  };
}
