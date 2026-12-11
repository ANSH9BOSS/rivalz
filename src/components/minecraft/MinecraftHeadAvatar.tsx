import React, { useEffect, useRef } from 'react';
import type { PlayerSkinContract } from '../../types/rivalzCore';
import {
  createFallbackSkinCanvas,
  loadCachedMinecraftSkinCanvas,
} from '../../engine/minecraft/MinecraftSkinEngine';

interface MinecraftHeadAvatarProps {
  skin: PlayerSkinContract;
  size?: number;
  sizePx?: number;
  alt?: string;
  className?: string;
}

/**
 * Crisp 2D pixel-art player face avatar (8x8 face + 8x8 hat overlay) extracted
 * directly from the cached 64x64 Minecraft skin canvas.
 */
export const MinecraftHeadAvatar: React.FC<MinecraftHeadAvatarProps> = ({
  skin,
  size,
  sizePx = 28,
  alt,
  className = '',
}) => {
  const resolvedSize = size ?? sizePx;
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    let alive = true;
    const drawHead = (src: HTMLCanvasElement) => {
      const target = canvasRef.current;
      if (!target || !alive) return;
      const ctx = target.getContext('2d');
      if (!ctx) return;
      ctx.imageSmoothingEnabled = false;
      ctx.clearRect(0, 0, target.width, target.height);
      // Base face region (8, 8, 8, 8)
      ctx.drawImage(src, 8, 8, 8, 8, 0, 0, target.width, target.height);
      // Outer hat overlay region (40, 8, 8, 8)
      ctx.drawImage(src, 40, 8, 8, 8, 0, 0, target.width, target.height);
    };

    // Draw instant procedural fallback first, then swap cleanly when skin loads
    drawHead(createFallbackSkinCanvas(skin.uuid || skin.username));
    void loadCachedMinecraftSkinCanvas(skin).then((src) => {
      if (alive) drawHead(src);
    });

    return () => {
      alive = false;
    };
  }, [skin]);

  return (
    <canvas
      ref={canvasRef}
      width={16}
      height={16}
      role={alt ? 'img' : undefined}
      aria-label={alt}
      aria-hidden={alt ? undefined : true}
      style={{
        width: `${resolvedSize}px`,
        height: `${resolvedSize}px`,
        imageRendering: 'pixelated',
      }}
      className={`block shrink-0 bg-[#121017] ${className}`}
    />
  );
};
