import * as THREE from 'three';
import type { TeamBannerSpec } from '../../types/rivalzCore';

const MC_DYE_HEX: Record<string, string> = {
  white: '#F9FFFE',
  orange: '#F9801D',
  magenta: '#C74EBD',
  light_blue: '#3AB3DA',
  yellow: '#FED83D',
  lime: '#80C71F',
  pink: '#F38BAA',
  gray: '#474F52',
  light_gray: '#9D9D97',
  cyan: '#169C9C',
  purple: '#8932B8',
  blue: '#3C44AA',
  brown: '#835432',
  green: '#5E7C16',
  red: '#B02E26',
  black: '#1D1D21',
};

export function resolveDyeHex(colorName: string | undefined): string {
  if (!colorName) return '#1D1D21';
  const key = colorName.toLowerCase().trim();
  return MC_DYE_HEX[key] ?? (/^#[0-9a-fA-F]{6}$/.test(key) ? key : '#1D1D21');
}

export function drawBannerToCanvas(
  banner: TeamBannerSpec | null | undefined,
  width = 64,
  height = 128,
): HTMLCanvasElement {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) return canvas;

  const baseInput = banner?.baseColor?.trim()
    ? banner.baseColor
    : banner?.colorHex || 'black';
  const baseHex = resolveDyeHex(baseInput);
  ctx.fillStyle = baseHex;
  ctx.fillRect(0, 0, width, height);

  const layers = Array.isArray(banner?.layers) ? banner.layers : [];
  if (layers.length === 0 && banner?.colorHex) {
    // Clean guild standard trim when a team has colorHex without custom banner layers
    ctx.fillStyle = 'rgba(0, 0, 0, 0.42)';
    ctx.fillRect(0, 0, width, Math.round(height * 0.14));
    ctx.fillRect(0, Math.round(height * 0.86), width, Math.round(height * 0.14));
    ctx.fillStyle = 'rgba(255, 255, 255, 0.14)';
    ctx.fillRect(Math.round(width * 0.44), Math.round(height * 0.18), Math.round(width * 0.12), Math.round(height * 0.64));
  }

  for (const layer of layers) {
    if (!layer || typeof layer !== 'object') continue;
    const col = resolveDyeHex(typeof layer.color === 'string' ? layer.color : undefined);
    ctx.fillStyle = col;
    const p = typeof layer.pattern === 'string' ? layer.pattern.toLowerCase() : '';

    if (p === 'stripe_center' || p === 'stripe_middle') {
      ctx.fillRect(Math.round(width * 0.34), 0, Math.round(width * 0.32), height);
    } else if (p === 'border') {
      const b = Math.max(4, Math.round(width * 0.14));
      ctx.fillRect(0, 0, width, b);
      ctx.fillRect(0, height - b, width, b);
      ctx.fillRect(0, 0, b, height);
      ctx.fillRect(width - b, 0, b, height);
    } else if (p === 'gradient_up' || p === 'gradient') {
      const grad = ctx.createLinearGradient(0, 0, 0, height);
      if (p === 'gradient_up') {
        grad.addColorStop(0, 'rgba(0,0,0,0)');
        grad.addColorStop(1, col);
      } else {
        grad.addColorStop(0, col);
        grad.addColorStop(1, 'rgba(0,0,0,0)');
      }
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, width, height);
    } else if (p === 'rhombus') {
      ctx.beginPath();
      ctx.moveTo(width / 2, height * 0.2);
      ctx.lineTo(width * 0.85, height / 2);
      ctx.lineTo(width / 2, height * 0.8);
      ctx.lineTo(width * 0.15, height / 2);
      ctx.closePath();
      ctx.fill();
    } else if (p === 'cross') {
      ctx.fillRect(Math.round(width * 0.38), 0, Math.round(width * 0.24), height);
      ctx.fillRect(0, Math.round(height * 0.38), width, Math.round(height * 0.16));
    } else if (p === 'triangle_top') {
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.lineTo(width, 0);
      ctx.lineTo(width / 2, height * 0.42);
      ctx.closePath();
      ctx.fill();
    } else if (p === 'triangle_bottom') {
      ctx.beginPath();
      ctx.moveTo(0, height);
      ctx.lineTo(width, height);
      ctx.lineTo(width / 2, height * 0.58);
      ctx.closePath();
      ctx.fill();
    } else if (p === 'diagonal_left') {
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.lineTo(width, 0);
      ctx.lineTo(0, height);
      ctx.closePath();
      ctx.fill();
    } else if (p === 'half_horizontal') {
      ctx.fillRect(0, 0, width, Math.round(height / 2));
    } else if (p === 'half_vertical') {
      ctx.fillRect(0, 0, Math.round(width / 2), height);
    } else {
      ctx.fillRect(Math.round(width * 0.25), Math.round(height * 0.25), Math.round(width * 0.5), Math.round(height * 0.5));
    }
  }

  // Subtle woven pixel shading
  ctx.fillStyle = 'rgba(0,0,0,0.12)';
  for (let y = 0; y < height; y += 4) {
    ctx.fillRect(0, y, width, 1);
  }
  return canvas;
}

const BANNER_TEX_CACHE = new Map<string, THREE.CanvasTexture>();

export function getMinecraftBannerTexture(
  banner: TeamBannerSpec | null | undefined,
): THREE.CanvasTexture {
  const key = JSON.stringify(banner ?? { baseColor: 'black', layers: [] });
  const existing = BANNER_TEX_CACHE.get(key);
  if (existing) return existing;

  const canvas = drawBannerToCanvas(banner, 48, 96);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.magFilter = THREE.NearestFilter;
  tex.minFilter = THREE.NearestFilter;
  tex.generateMipmaps = false;
  tex.needsUpdate = true;
  BANNER_TEX_CACHE.set(key, tex);
  return tex;
}
