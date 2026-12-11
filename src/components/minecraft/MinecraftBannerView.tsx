import React, { useEffect, useRef } from 'react';
import type { TeamBannerSpec } from '../../types/rivalzCore';
import { drawBannerToCanvas } from '../../engine/minecraft/MinecraftBannerTexture';

interface MinecraftBannerViewProps {
  banner: TeamBannerSpec | null | undefined;
  alt: string;
  className?: string;
  widthPx?: number;
  heightPx?: number;
}

export const MinecraftBannerView: React.FC<MinecraftBannerViewProps> = ({
  banner,
  alt,
  className = '',
  widthPx = 32,
  heightPx = 64,
}) => {
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const target = canvasRef.current;
    if (!target) return;
    const offscreen = drawBannerToCanvas(banner, 32, 64);
    const ctx = target.getContext('2d');
    if (!ctx) return;
    ctx.imageSmoothingEnabled = false;
    ctx.clearRect(0, 0, target.width, target.height);
    ctx.drawImage(offscreen, 0, 0, target.width, target.height);
  }, [banner]);

  return (
    <canvas
      ref={canvasRef}
      width={32}
      height={64}
      aria-label={alt}
      role="img"
      style={{
        width: `${widthPx}px`,
        height: `${heightPx}px`,
        imageRendering: 'pixelated',
      }}
      className={`block shrink-0 border border-white/15 bg-[#121017] shadow-md ${className}`}
    />
  );
};
