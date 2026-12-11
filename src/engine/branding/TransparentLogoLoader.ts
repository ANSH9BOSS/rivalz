import type { ConceptId } from '../../types/brand';

const HTML_IMAGE_CACHE = new Map<string, Promise<HTMLImageElement>>();
const TRANSPARENT_URL_CACHE = new Map<string, Promise<string>>();

export function loadBrandImage(url: string): Promise<HTMLImageElement> {
  const existing = HTML_IMAGE_CACHE.get(url);
  if (existing) return existing;

  const p = new Promise<HTMLImageElement>((resolve, reject) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error(`Failed to load brand image: ${url}`));
    img.src = url;
  });

  HTML_IMAGE_CACHE.set(url, p);
  return p;
}

/**
 * Strips pure/near-black exterior background and pure-black enclosed handle voids
 * from opaque RGB concept artwork (such as Ranked SMP's championship trophy PNG)
 * without altering any interior colored pixels, shape, proportions, or palette.
 */
export function stripOpaqueBlackBackground(
  data: Uint8ClampedArray,
  width: number,
  height: number,
): void {
  const total = width * height;
  const visited = new Uint8Array(total);
  const queue = new Int32Array(total);
  let head = 0;
  let tail = 0;

  const isExteriorBlack = (idx: number): boolean => {
    const o = idx * 4;
    const r = data[o];
    const g = data[o + 1];
    const b = data[o + 2];
    const a = data[o + 3];
    if (a < 20) return true;
    const maxC = Math.max(r, g, b);
    // Exterior pure black + dark anti-aliased fringe (preserves dark red/brown >= 38)
    return maxC <= 24;
  };

  const enqueueIfBlack = (x: number, y: number) => {
    if (x < 0 || y < 0 || x >= width || y >= height) return;
    const idx = y * width + x;
    if (visited[idx]) return;
    if (!isExteriorBlack(idx)) return;
    visited[idx] = 1;
    queue[tail++] = idx;
  };

  for (let x = 0; x < width; x++) {
    enqueueIfBlack(x, 0);
    enqueueIfBlack(x, height - 1);
  }
  for (let y = 1; y < height - 1; y++) {
    enqueueIfBlack(0, y);
    enqueueIfBlack(width - 1, y);
  }

  while (head < tail) {
    const cur = queue[head++];
    data[cur * 4 + 3] = 0;
    const cx = cur % width;
    const cy = (cur - cx) / width;
    if (cx > 0) enqueueIfBlack(cx - 1, cy);
    if (cx + 1 < width) enqueueIfBlack(cx + 1, cy);
    if (cy > 0) enqueueIfBlack(cx, cy - 1);
    if (cy + 1 < height) enqueueIfBlack(cx, cy + 1);
  }

  // Also clear pure black enclosed handle holes (strict threshold so dark browns stay solid)
  for (let i = 0; i < total; i++) {
    const o = i * 4;
    if (data[o + 3] === 0) continue;
    const maxC = Math.max(data[o], data[o + 1], data[o + 2]);
    if (maxC <= 14) {
      data[o + 3] = 0;
    } else if (maxC <= 26) {
      // Soft feather only along true black silhouette fringe
      const alphaScale = (maxC - 14) / 12;
      data[o + 3] = Math.round(data[o + 3] * alphaScale);
    }
  }
}

/**
 * Returns a cached transparent-background PNG data URL for any concept logo asset
 * that ships on an opaque black background (e.g., ranked). Leaves already-transparent
 * assets (e.g., corrupted) completely untouched.
 */
export function getTransparentLogoDataUrl(
  conceptId: ConceptId,
  logoPath: string,
): Promise<string> {
  if (conceptId !== 'ranked') {
    return Promise.resolve(logoPath);
  }

  const cacheKey = `${conceptId}:${logoPath}`;
  const cached = TRANSPARENT_URL_CACHE.get(cacheKey);
  if (cached) return cached;

  const p = (async () => {
    const img = await loadBrandImage(logoPath);
    const size = 512;
    const canvas = document.createElement('canvas');
    canvas.width = size;
    canvas.height = size;
    const ctx = canvas.getContext('2d', { willReadFrequently: true });
    if (!ctx) return logoPath;

    ctx.clearRect(0, 0, size, size);
    ctx.drawImage(img, 0, 0, size, size);
    const imageData = ctx.getImageData(0, 0, size, size);
    stripOpaqueBlackBackground(imageData.data, size, size);
    ctx.putImageData(imageData, 0, 0);
    return canvas.toDataURL('image/png');
  })().catch(() => logoPath);

  TRANSPARENT_URL_CACHE.set(cacheKey, p);
  return p;
}

/**
 * Decodes and point-samples an official concept PNG onto a crisp pixel grid for true
 * 3D extruded sculptural reconstruction without blurring pixel edges.
 */
export async function loadCrispLogoPixelGrid(
  logoPath: string,
  gridSize: number,
  stripBlackBg: boolean,
): Promise<{
  rgba: Uint8ClampedArray;
  width: number;
  height: number;
  hiResCanvas: HTMLCanvasElement;
}> {
  const img = await loadBrandImage(logoPath);

  const sampleSize = 256;
  const hiResCanvas = document.createElement('canvas');
  hiResCanvas.width = sampleSize;
  hiResCanvas.height = sampleSize;
  const hiCtx = hiResCanvas.getContext('2d', { willReadFrequently: true });
  if (!hiCtx) {
    throw new Error('2D context unavailable for logo sampling.');
  }
  hiCtx.clearRect(0, 0, sampleSize, sampleSize);
  hiCtx.drawImage(img, 0, 0, sampleSize, sampleSize);

  const hiData = hiCtx.getImageData(0, 0, sampleSize, sampleSize);
  if (stripBlackBg) {
    stripOpaqueBlackBackground(hiData.data, sampleSize, sampleSize);
    hiCtx.putImageData(hiData, 0, 0);
  }

  const outRgba = new Uint8ClampedArray(gridSize * gridSize * 4);
  const src = hiData.data;

  for (let gy = 0; gy < gridSize; gy++) {
    const sy = Math.min(
      sampleSize - 1,
      Math.floor(((gy + 0.5) * sampleSize) / gridSize),
    );
    for (let gx = 0; gx < gridSize; gx++) {
      const sx = Math.min(
        sampleSize - 1,
        Math.floor(((gx + 0.5) * sampleSize) / gridSize),
      );
      const si = (sy * sampleSize + sx) * 4;
      const di = (gy * gridSize + gx) * 4;
      outRgba[di] = src[si];
      outRgba[di + 1] = src[si + 1];
      outRgba[di + 2] = src[si + 2];
      outRgba[di + 3] = src[si + 3] >= 128 ? 255 : 0;
    }
  }

  return {
    rgba: outRgba,
    width: gridSize,
    height: gridSize,
    hiResCanvas,
  };
}
