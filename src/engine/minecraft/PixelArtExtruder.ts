import * as THREE from 'three';

export interface ExtrudedPixelResult {
  geometry: THREE.BufferGeometry;
  texture: THREE.Texture;
  emissiveTexture: THREE.Texture;
  width: number;
  height: number;
  solidPixelCount: number;
}

const EXTRUSION_CACHE = new Map<string, Promise<ExtrudedPixelResult>>();

function loadHtmlImage(url: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error(`Failed to load pixel sprite: ${url}`));
    img.src = url;
  });
}

/**
 * Pure vertex-buffered pixel silhouette extruder.
 * Converts an RGBA buffer of size (w × h) into a single merged, Box3-centered Three.js
 * BufferGeometry with crisp per-pixel face quads, solid perimeter extrusion depth walls,
 * neutral directional shading (paired with NearestFilter sRGB texture map), and strict
 * opaque pixel silhouette bounds (alpha >= 128).
 */
export function buildPixelExtrusionGeometryFromRgba(
  rgba: Uint8ClampedArray,
  width: number,
  height: number,
  targetWorldHeight = 1.48,
  depthFraction = 0.088,
): { geometry: THREE.BufferGeometry; solidPixelCount: number } {
  const pixelSize = targetWorldHeight / Math.max(1, height);
  const halfW = width * pixelSize * 0.5;
  const halfH = height * pixelSize * 0.5;
  const depth = targetWorldHeight * depthFraction;
  const halfZ = depth * 0.5;

  const isSolid = (px: number, py: number): boolean => {
    if (px < 0 || py < 0 || px >= width || py >= height) return false;
    return rgba[(py * width + px) * 4 + 3] >= 128;
  };

  const positions: number[] = [];
  const normals: number[] = [];
  const colors: number[] = [];
  const uvs: number[] = [];

  let solidPixelCount = 0;

  const pushQuad = (
    p0: [number, number, number],
    p1: [number, number, number],
    p2: [number, number, number],
    p3: [number, number, number],
    n: [number, number, number],
    shade: number,
    uv0: [number, number],
    uv1: [number, number],
    uv2: [number, number],
    uv3: [number, number],
  ) => {
    positions.push(...p0, ...p1, ...p2, ...p0, ...p2, ...p3);
    for (let i = 0; i < 6; i++) {
      normals.push(...n);
      colors.push(shade, shade, shade);
    }
    uvs.push(...uv0, ...uv1, ...uv2, ...uv0, ...uv2, ...uv3);
  };

  const epsU = 0.04 / Math.max(1, width);
  const epsV = 0.04 / Math.max(1, height);

  for (let py = 0; py < height; py++) {
    for (let px = 0; px < width; px++) {
      if (!isSolid(px, py)) continue;
      solidPixelCount += 1;

      const x0 = -halfW + px * pixelSize;
      const x1 = x0 + pixelSize;
      const y1 = halfH - py * pixelSize;
      const y0 = y1 - pixelSize;

      // Inset UVs slightly inside the texel so NearestFilter never bleeds transparent neighbors
      const u0 = px / width + epsU;
      const u1 = (px + 1) / width - epsU;
      const vTop = 1 - py / height - epsV;
      const vBot = 1 - (py + 1) / height + epsV;
      const uMid = (px + 0.5) / width;
      const vMid = 1 - (py + 0.5) / height;

      // Front (+Z) & Back (-Z) faces carrying exact original pixel texture
      pushQuad(
        [x0, y0, halfZ],
        [x1, y0, halfZ],
        [x1, y1, halfZ],
        [x0, y1, halfZ],
        [0, 0, 1],
        1.0,
        [u0, vBot],
        [u1, vBot],
        [u1, vTop],
        [u0, vTop],
      );

      pushQuad(
        [x1, y0, -halfZ],
        [x0, y0, -halfZ],
        [x0, y1, -halfZ],
        [x1, y1, -halfZ],
        [0, 0, -1],
        0.92,
        [u1, vBot],
        [u0, vBot],
        [u0, vTop],
        [u1, vTop],
      );

      // Perimeter extrusion walls strictly along exposed silhouette boundary edges
      if (!isSolid(px - 1, py)) {
        pushQuad(
          [x0, y0, -halfZ],
          [x0, y0, halfZ],
          [x0, y1, halfZ],
          [x0, y1, -halfZ],
          [-1, 0, 0],
          0.78,
          [uMid, vMid],
          [uMid, vMid],
          [uMid, vMid],
          [uMid, vMid],
        );
      }
      if (!isSolid(px + 1, py)) {
        pushQuad(
          [x1, y0, halfZ],
          [x1, y0, -halfZ],
          [x1, y1, -halfZ],
          [x1, y1, halfZ],
          [1, 0, 0],
          0.82,
          [uMid, vMid],
          [uMid, vMid],
          [uMid, vMid],
          [uMid, vMid],
        );
      }
      if (!isSolid(px, py - 1)) {
        pushQuad(
          [x0, y1, halfZ],
          [x1, y1, halfZ],
          [x1, y1, -halfZ],
          [x0, y1, -halfZ],
          [0, 1, 0],
          0.9,
          [uMid, vMid],
          [uMid, vMid],
          [uMid, vMid],
          [uMid, vMid],
        );
      }
      if (!isSolid(px, py + 1)) {
        pushQuad(
          [x0, y0, -halfZ],
          [x1, y0, -halfZ],
          [x1, y0, halfZ],
          [x0, y0, halfZ],
          [0, -1, 0],
          0.68,
          [uMid, vMid],
          [uMid, vMid],
          [uMid, vMid],
          [uMid, vMid],
        );
      }
    }
  }

  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
  geometry.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));

  // Normalize exact visual center via Box3
  geometry.computeBoundingBox();
  if (geometry.boundingBox && !geometry.boundingBox.isEmpty()) {
    const center = geometry.boundingBox.getCenter(new THREE.Vector3());
    geometry.translate(-center.x, -center.y, -center.z);
  }
  geometry.computeBoundingSphere();

  return { geometry, solidPixelCount };
}

/**
 * Generates a selective emissive pixel texture from RGBA data so only genuinely luminous
 * inner emblem pixels receive subtle glow/bloom while dark obsidian borders remain non-emissive.
 */
function buildSelectiveEmissiveCanvas(
  rgba: Uint8ClampedArray,
  width: number,
  height: number,
): HTMLCanvasElement {
  const eCanvas = document.createElement('canvas');
  eCanvas.width = width;
  eCanvas.height = height;
  const eCtx = eCanvas.getContext('2d');
  if (!eCtx) return eCanvas;

  const out = eCtx.createImageData(width, height);
  for (let py = 0; py < height; py++) {
    for (let px = 0; px < width; px++) {
      const i = (py * width + px) * 4;
      const a = rgba[i + 3];
      if (a < 128) continue;

      const r = rgba[i];
      const g = rgba[i + 1];
      const b = rgba[i + 2];
      const maxC = Math.max(r, g, b);
      const minC = Math.min(r, g, b);
      const lum = (0.299 * r + 0.587 * g + 0.114 * b) / 255;
      const sat = maxC > 0 ? (maxC - minC) / maxC : 0;

      // Exclude outer 3px obsidian casing + dark border shades; keep luminous inner energy cores
      const insideInnerCore =
        px >= 4 && px <= width - 5 && py >= 4 && py <= height - 5;
      if (insideInnerCore && (lum > 0.42 || (sat > 0.52 && lum > 0.22))) {
        out.data[i] = r;
        out.data[i + 1] = g;
        out.data[i + 2] = b;
        out.data[i + 3] = 255;
      } else {
        out.data[i] = 0;
        out.data[i + 1] = 0;
        out.data[i + 2] = 0;
        out.data[i + 3] = 255;
      }
    }
  }
  eCtx.putImageData(out, 0, 0);
  return eCanvas;
}

/**
 * Loads an original 24×24 / 16×16 / 32×32 PNG sprite and builds a cached extruded 3D mesh
 * paired with crisp NearestFilter SRGBColorSpace color & selective-emissive textures.
 */
export function loadPixelExtrudedGeometry(
  spriteUrl: string,
  targetWorldHeight = 1.48,
): Promise<ExtrudedPixelResult> {
  const key = `${spriteUrl}|${targetWorldHeight}`;
  const cached = EXTRUSION_CACHE.get(key);
  if (cached) return cached;

  const promise = (async () => {
    const img = await loadHtmlImage(spriteUrl);
    const w = img.naturalWidth || img.width || 24;
    const h = img.naturalHeight || img.height || 24;

    const canvas = document.createElement('canvas');
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext('2d', { willReadFrequently: true });
    if (!ctx) {
      throw new Error('2D context unavailable for pixel extrusion.');
    }
    ctx.clearRect(0, 0, w, h);
    ctx.imageSmoothingEnabled = false;
    ctx.drawImage(img, 0, 0, w, h);

    const imageData = ctx.getImageData(0, 0, w, h);
    const { geometry, solidPixelCount } = buildPixelExtrusionGeometryFromRgba(
      imageData.data,
      w,
      h,
      targetWorldHeight,
    );

    const texture = new THREE.CanvasTexture(canvas);
    texture.magFilter = THREE.NearestFilter;
    texture.minFilter = THREE.NearestFilter;
    texture.generateMipmaps = false;
    texture.colorSpace = THREE.SRGBColorSpace;
    texture.needsUpdate = true;

    const emissiveCanvas = buildSelectiveEmissiveCanvas(imageData.data, w, h);
    const emissiveTexture = new THREE.CanvasTexture(emissiveCanvas);
    emissiveTexture.magFilter = THREE.NearestFilter;
    emissiveTexture.minFilter = THREE.NearestFilter;
    emissiveTexture.generateMipmaps = false;
    emissiveTexture.colorSpace = THREE.SRGBColorSpace;
    emissiveTexture.needsUpdate = true;

    return {
      geometry,
      texture,
      emissiveTexture,
      width: w,
      height: h,
      solidPixelCount,
    };
  })();

  EXTRUSION_CACHE.set(key, promise);
  return promise;
}
