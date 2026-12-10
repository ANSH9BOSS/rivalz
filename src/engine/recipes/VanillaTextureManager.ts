import * as THREE from 'three';

export interface PixelSamplePoint {
  /** Normalized [-0.5 .. +0.5] X coordinate */
  nx: number;
  /** Normalized [-0.5 .. +0.5] Y coordinate */
  ny: number;
  r: number;
  g: number;
  b: number;
}

export interface LoadedVanillaTexture {
  url: string;
  texture: THREE.CanvasTexture;
  width: number;
  height: number;
  frameHeight: number;
  rgba: Uint8ClampedArray;
  samples: PixelSamplePoint[];
  animated: boolean;
  updateAnimation?: (tickFloat: number) => void;
}

interface McmetaAnimationSpec {
  frametime?: number;
  interpolate?: boolean;
  frames?: Array<number | { index: number; time?: number }>;
}

function loadHtmlImage(url: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error(`Failed to load vanilla texture: ${url}`));
    img.src = url;
  });
}

function configureNearestSrgb(tex: THREE.Texture): void {
  tex.magFilter = THREE.NearestFilter;
  tex.minFilter = THREE.NearestFilter;
  tex.generateMipmaps = false;
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.ClampToEdgeWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  tex.needsUpdate = true;
}

function buildPixelSamples(
  rgba: Uint8ClampedArray,
  width: number,
  height: number,
): PixelSamplePoint[] {
  const out: PixelSamplePoint[] = [];
  for (let py = 0; py < height; py++) {
    for (let px = 0; px < width; px++) {
      const idx = (py * width + px) * 4;
      if (rgba[idx + 3] < 128) continue;
      out.push({
        nx: (px + 0.5) / width - 0.5,
        ny: 0.5 - (py + 0.5) / height,
        r: rgba[idx] / 255,
        g: rgba[idx + 1] / 255,
        b: rgba[idx + 2] / 255,
      });
    }
  }
  return out;
}

class VanillaTextureManagerImpl {
  private readonly cache = new Map<string, Promise<LoadedVanillaTexture>>();
  private readonly animatedUpdaters = new Set<(tickFloat: number) => void>();
  private glintTexturePromise: Promise<THREE.Texture> | null = null;

  public loadTexture(
    textureUrl: string,
    mcmetaUrl?: string,
  ): Promise<LoadedVanillaTexture> {
    const key = `${textureUrl}|${mcmetaUrl ?? ''}`;
    const existing = this.cache.get(key);
    if (existing) return existing;

    const promise = this.loadInternal(textureUrl, mcmetaUrl);
    this.cache.set(key, promise);
    return promise;
  }

  private async loadInternal(
    textureUrl: string,
    mcmetaUrl?: string,
  ): Promise<LoadedVanillaTexture> {
    const img = await loadHtmlImage(textureUrl);
    const natW = img.naturalWidth || img.width || 16;
    const natH = img.naturalHeight || img.height || 16;

    let animSpec: McmetaAnimationSpec | null = null;
    if (mcmetaUrl) {
      try {
        const res = await fetch(mcmetaUrl, { cache: 'force-cache' });
        if (res.ok) {
          const json = (await res.json()) as { animation?: McmetaAnimationSpec };
          if (json?.animation) animSpec = json.animation;
        }
      } catch {
        // Fallback smoothly to non-interpolated square frames
      }
    }

    const isVerticalStrip = natH > natW && natH % natW === 0;
    const frameW = natW;
    const frameH = isVerticalStrip ? natW : natH;
    const frameCount = isVerticalStrip ? Math.max(1, Math.floor(natH / natW)) : 1;

    // Extract full source pixels once
    const srcCanvas = document.createElement('canvas');
    srcCanvas.width = natW;
    srcCanvas.height = natH;
    const srcCtx = srcCanvas.getContext('2d', { willReadFrequently: true });
    if (!srcCtx) {
      throw new Error('2D context unavailable for vanilla texture');
    }
    srcCtx.imageSmoothingEnabled = false;
    srcCtx.drawImage(img, 0, 0, natW, natH);

    // Working frame canvas (first frame by default, updated every tick if animated)
    const frameCanvas = document.createElement('canvas');
    frameCanvas.width = frameW;
    frameCanvas.height = frameH;
    const frameCtx = frameCanvas.getContext('2d', { willReadFrequently: true });
    if (!frameCtx) {
      throw new Error('2D frame context unavailable');
    }
    frameCtx.imageSmoothingEnabled = false;
    frameCtx.drawImage(srcCanvas, 0, 0, frameW, frameH, 0, 0, frameW, frameH);

    const frameRgba = frameCtx.getImageData(0, 0, frameW, frameH).data;
    const texture = new THREE.CanvasTexture(frameCanvas);
    configureNearestSrgb(texture);

    if (!isVerticalStrip || frameCount <= 1) {
      return {
        url: textureUrl,
        texture,
        width: frameW,
        height: frameH,
        frameHeight: frameH,
        rgba: frameRgba,
        samples: buildPixelSamples(frameRgba, frameW, frameH),
        animated: false,
      };
    }

    // Extract individual animation frames for crisp 20-TPS frame stepping / interpolation
    const framesData: Uint8ClampedArray[] = [];
    for (let f = 0; f < frameCount; f++) {
      framesData.push(srcCtx.getImageData(0, f * frameH, frameW, frameH).data);
    }

    const defaultFrameTime = Math.max(1, animSpec?.frametime ?? 4);
    const interpolate = Boolean(animSpec?.interpolate);
    const timeline: Array<{ index: number; time: number }> =
      animSpec?.frames && animSpec.frames.length > 0
        ? animSpec.frames.map((entry) =>
            typeof entry === 'number'
              ? { index: Math.max(0, Math.min(frameCount - 1, entry)), time: defaultFrameTime }
              : {
                  index: Math.max(0, Math.min(frameCount - 1, entry.index)),
                  time: Math.max(1, entry.time ?? defaultFrameTime),
                },
          )
        : Array.from({ length: frameCount }, (_, i) => ({
            index: i,
            time: defaultFrameTime,
          }));

    const totalTicks = timeline.reduce((sum, item) => sum + item.time, 0);
    const outImg = frameCtx.createImageData(frameW, frameH);
    let lastRenderKey = '';

    const updateAnimation = (tickFloat: number) => {
      const modTick = ((tickFloat % totalTicks) + totalTicks) % totalTicks;
      let accum = 0;
      let curIdx = 0;
      for (let i = 0; i < timeline.length; i++) {
        if (modTick < accum + timeline[i].time) {
          curIdx = i;
          break;
        }
        accum += timeline[i].time;
      }

      const nextIdx = (curIdx + 1) % timeline.length;
      const curSpec = timeline[curIdx];
      const nextSpec = timeline[nextIdx];
      const frac = Math.max(0, Math.min(1, (modTick - accum) / curSpec.time));

      const quantFrac = interpolate ? Math.round(frac * 8) / 8 : 0;
      const key = `${curSpec.index}:${nextSpec.index}:${quantFrac}`;
      if (key === lastRenderKey) return;
      lastRenderKey = key;

      const a = framesData[curSpec.index];
      const b = framesData[nextSpec.index];
      const dst = outImg.data;
      if (!interpolate || quantFrac === 0) {
        dst.set(a);
      } else {
        const inv = 1 - quantFrac;
        for (let i = 0; i < dst.length; i += 4) {
          dst[i] = Math.round(a[i] * inv + b[i] * quantFrac);
          dst[i + 1] = Math.round(a[i + 1] * inv + b[i + 1] * quantFrac);
          dst[i + 2] = Math.round(a[i + 2] * inv + b[i + 2] * quantFrac);
          dst[i + 3] = Math.round(a[i + 3] * inv + b[i + 3] * quantFrac);
        }
      }
      frameCtx.putImageData(outImg, 0, 0);
      texture.needsUpdate = true;
    };

    this.animatedUpdaters.add(updateAnimation);

    return {
      url: textureUrl,
      texture,
      width: frameW,
      height: frameH,
      frameHeight: frameH,
      rgba: frameRgba,
      samples: buildPixelSamples(frameRgba, frameW, frameH),
      animated: true,
      updateAnimation,
    };
  }

  public loadEnchantmentGlint(): Promise<THREE.Texture> {
    if (this.glintTexturePromise) return this.glintTexturePromise;
    this.glintTexturePromise = loadHtmlImage(
      '/assets/minecraft/textures/misc/enchanted_glint_item.png',
    ).then((img) => {
      const tex = new THREE.Texture(img);
      tex.magFilter = THREE.NearestFilter;
      tex.minFilter = THREE.NearestFilter;
      tex.generateMipmaps = false;
      tex.colorSpace = THREE.SRGBColorSpace;
      tex.wrapS = THREE.RepeatWrapping;
      tex.wrapT = THREE.RepeatWrapping;
      tex.needsUpdate = true;
      return tex;
    });
    return this.glintTexturePromise;
  }

  public stepAnimations(elapsedSec: number): void {
    const tickFloat = elapsedSec * 20;
    this.animatedUpdaters.forEach((fn) => fn(tickFloat));
  }

  public disposeAll(): void {
    this.animatedUpdaters.clear();
    this.cache.forEach((p) => {
      void p
        .then((res) => {
          res.texture.dispose();
        })
        .catch(() => {});
    });
    this.cache.clear();
    if (this.glintTexturePromise) {
      void this.glintTexturePromise
        .then((tex) => tex.dispose())
        .catch(() => {});
      this.glintTexturePromise = null;
    }
  }
}

export const vanillaTextureManager = new VanillaTextureManagerImpl();
