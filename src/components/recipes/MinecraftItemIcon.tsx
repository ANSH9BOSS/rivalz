import React, { useEffect, useRef } from 'react';
import {
  ITEMS_BY_ID,
  type VanillaItemId,
} from '../../data/recipes.data';

interface MinecraftItemIconProps {
  itemId: VanillaItemId;
  size?: number;
  className?: string;
}

const THUMB_DATA_CACHE = new Map<string, string>();

function loadImg(url: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error(url));
    img.src = url;
  });
}

function drawIsoCube(
  ctx: CanvasRenderingContext2D,
  topImg: HTMLImageElement | HTMLCanvasElement,
  leftImg: HTMLImageElement | HTMLCanvasElement,
  rightImg: HTMLImageElement | HTMLCanvasElement,
  sxTop: [number, number, number, number],
  sxLeft: [number, number, number, number],
  sxRight: [number, number, number, number],
  size: number,
  alphaTop = 1,
): void {
  const cx = size * 0.5;
  const cy = size * 0.5;
  const rx = size * 0.38;
  const ry = size * 0.19;
  const h = size * 0.44;

  // Helper to draw textured affine quad onto isometric face
  const drawFace = (
    src: HTMLImageElement | HTMLCanvasElement,
    rect: [number, number, number, number],
    a: number,
    b: number,
    c: number,
    d: number,
    e: number,
    f: number,
    bright: string | null,
    opacity = 1,
  ) => {
    const [sx, sy, sw, sh] = rect;
    const tile = document.createElement('canvas');
    tile.width = sw;
    tile.height = sh;
    const tCtx = tile.getContext('2d');
    if (!tCtx) return;
    tCtx.imageSmoothingEnabled = false;
    tCtx.drawImage(src, sx, sy, sw, sh, 0, 0, sw, sh);
    if (bright) {
      tCtx.fillStyle = bright;
      tCtx.fillRect(0, 0, sw, sh);
    }

    ctx.save();
    ctx.globalAlpha = opacity;
    ctx.imageSmoothingEnabled = false;
    ctx.setTransform(a, b, c, d, e, f);
    ctx.drawImage(tile, 0, 0, 1, 1);
    ctx.restore();
  };

  // Top diamond: (cx, cy-h) -> (cx+rx, cy-h+ry) -> (cx, cy-h+2*ry) -> (cx-rx, cy-h+ry)
  const topY = cy - h * 0.52;
  drawFace(
    topImg,
    sxTop,
    rx,
    ry,
    -rx,
    ry,
    cx,
    topY - ry,
    null,
    alphaTop,
  );
  // Left face
  drawFace(
    leftImg,
    sxLeft,
    rx,
    ry,
    0,
    h,
    cx - rx,
    topY,
    'rgba(0,0,0,0.16)',
    alphaTop,
  );
  // Right face
  drawFace(
    rightImg,
    sxRight,
    rx,
    -ry,
    0,
    h,
    cx,
    topY + ry,
    'rgba(0,0,0,0.34)',
    alphaTop,
  );
}

async function renderIconToCanvas(
  canvas: HTMLCanvasElement,
  itemId: VanillaItemId,
  pxSize: number,
): Promise<void> {
  const ctx = canvas.getContext('2d');
  if (!ctx) return;
  ctx.clearRect(0, 0, pxSize, pxSize);
  ctx.imageSmoothingEnabled = false;

  const spec = ITEMS_BY_ID[itemId];

  // Fast crisp square crops / isometric composites for multi-part blocks & sprite strips
  if (itemId === 'minecraft:magma_block') {
    const img = await loadImg(spec.texturePath);
    ctx.drawImage(img, 0, 0, 16, 16, 0, 0, pxSize, pxSize);
    return;
  }

  if (itemId === 'minecraft:chest' || itemId === 'minecraft:ender_chest') {
    const img = await loadImg(spec.texturePath);
    drawIsoCube(
      ctx,
      img,
      img,
      img,
      [14, 0, 14, 14],
      [42, 33, 14, 10],
      [28, 33, 14, 10],
      pxSize,
    );
    return;
  }

  if (itemId === 'minecraft:honey_block') {
    const [topImg, sideImg] = await Promise.all([
      loadImg('/assets/minecraft/textures/block/honey_block_top.png'),
      loadImg('/assets/minecraft/textures/block/honey_block_side.png'),
    ]);
    drawIsoCube(
      ctx,
      topImg,
      sideImg,
      sideImg,
      [0, 0, 16, 16],
      [0, 0, 16, 16],
      [0, 0, 16, 16],
      pxSize,
    );
    return;
  }

  if (itemId === 'minecraft:observer') {
    const [topImg, frontImg, sideImg] = await Promise.all([
      loadImg('/assets/minecraft/textures/block/observer_top.png'),
      loadImg('/assets/minecraft/textures/block/observer_front.png'),
      loadImg('/assets/minecraft/textures/block/observer_side.png'),
    ]);
    drawIsoCube(
      ctx,
      topImg,
      frontImg,
      sideImg,
      [0, 0, 16, 16],
      [0, 0, 16, 16],
      [0, 0, 16, 16],
      pxSize,
    );
    return;
  }

  if (itemId === 'minecraft:yellow_shulker_box') {
    const img = await loadImg(spec.texturePath);
    drawIsoCube(
      ctx,
      img,
      img,
      img,
      [16, 0, 16, 16],
      [16, 16, 16, 16],
      [32, 16, 16, 16],
      pxSize,
    );
    return;
  }

  if (itemId === 'minecraft:cobblestone') {
    const img = await loadImg(spec.texturePath);
    drawIsoCube(
      ctx,
      img,
      img,
      img,
      [0, 0, 16, 16],
      [0, 0, 16, 16],
      [0, 0, 16, 16],
      pxSize,
    );
    return;
  }

  if (itemId === 'minecraft:anvil') {
    const [bodyImg, topImg] = await Promise.all([
      loadImg('/assets/minecraft/textures/block/anvil.png'),
      loadImg('/assets/minecraft/textures/block/anvil_top.png'),
    ]);
    // Authentic blocky front-iso anvil silhouette built directly from anvil.png & anvil_top.png
    const u = pxSize / 16;
    ctx.drawImage(topImg, 3, 0, 10, 16, 3 * u, 2 * u, 10 * u, 4 * u);
    ctx.drawImage(bodyImg, 3, 0, 10, 6, 3 * u, 5 * u, 10 * u, 4.5 * u);
    ctx.drawImage(bodyImg, 6, 6, 4, 5, 6 * u, 9.5 * u, 4 * u, 3 * u);
    ctx.drawImage(bodyImg, 2, 12, 12, 4, 2 * u, 12.2 * u, 12 * u, 3.2 * u);
    return;
  }

  if (itemId === 'minecraft:white_bed') {
    const img = await loadImg(spec.texturePath);
    // Clean isometric top-angled render of pillow + white blanket from entity/bed/white.png
    const u = pxSize / 16;
    ctx.drawImage(img, 6, 6, 16, 16, 1 * u, 3 * u, 7 * u, 10 * u);
    ctx.drawImage(img, 6, 28, 16, 16, 8 * u, 3 * u, 7 * u, 10 * u);
    ctx.drawImage(img, 50, 3, 3, 3, 1.4 * u, 12.6 * u, 1.8 * u, 2.2 * u);
    ctx.drawImage(img, 50, 3, 3, 3, 12.8 * u, 12.6 * u, 1.8 * u, 2.2 * u);
    return;
  }

  const img = await loadImg(spec.texturePath);
  ctx.drawImage(img, 0, 0, pxSize, pxSize);
}

/**
 * Renders an authentic pixel-crisp 2D Minecraft 1.21.11 item or composite block thumbnail
 * using the genuine PNG textures on disk (zero fabricated placeholders or stretched animation strips).
 */
export const MinecraftItemIcon: React.FC<MinecraftItemIconProps> = ({
  itemId,
  size = 28,
  className = '',
}) => {
  const spec = ITEMS_BY_ID[itemId];
  const needsCanvas =
    spec.modelKind !== 'extruded-item' || itemId === 'minecraft:magma_block';
  const imgRef = useRef<HTMLImageElement>(null);

  useEffect(() => {
    if (!needsCanvas) return;
    const key = `${itemId}:${size}`;
    const cached = THUMB_DATA_CACHE.get(key);
    if (cached && imgRef.current) {
      imgRef.current.src = cached;
      return;
    }

    let alive = true;
    const off = document.createElement('canvas');
    const renderPx = Math.max(32, size * 2);
    off.width = renderPx;
    off.height = renderPx;
    void renderIconToCanvas(off, itemId, renderPx)
      .then(() => {
        if (!alive) return;
        const url = off.toDataURL('image/png');
        THUMB_DATA_CACHE.set(key, url);
        if (imgRef.current) imgRef.current.src = url;
      })
      .catch(() => {});

    return () => {
      alive = false;
    };
  }, [itemId, size, needsCanvas]);

  return (
    <img
      ref={needsCanvas ? imgRef : undefined}
      src={needsCanvas ? undefined : spec.texturePath}
      alt={spec.name}
      width={size}
      height={size}
      draggable={false}
      className={`pixel-art select-none shrink-0 object-contain ${className}`}
      style={{ width: size, height: size }}
    />
  );
};
