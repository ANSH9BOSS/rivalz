import React, { useState } from 'react';
import { BRAND_CONFIG } from '../../config/brand';

interface RivalzLogoProps {
  className?: string;
  size?: 'xs' | 'nav' | 'sm' | 'md' | 'lg' | 'hero';
  priority?: boolean;
  onLoad?: () => void;
  onError?: () => void;
}

const HEIGHT_CLASS: Record<NonNullable<RivalzLogoProps['size']>, string> = {
  xs: 'h-7 w-auto',
  nav: 'h-9 sm:h-10 w-auto',
  sm: 'h-9 md:h-10 w-auto',
  md: 'h-12 md:h-14 w-auto',
  lg: 'h-16 md:h-20 w-auto',
  hero: 'h-16 sm:h-20 md:h-24 w-auto',
};

/**
 * Renders the official RivalzSmp logo image preserving original proportions,
 * colours, and transparency without unnecessary background cards or distortion.
 */
export const RivalzLogo: React.FC<RivalzLogoProps> = ({
  className = '',
  size = 'sm',
  priority = false,
  onLoad,
  onError,
}) => {
  const [fallbackLevel, setFallbackLevel] = useState<0 | 1 | 2>(0);

  if (fallbackLevel === 2) {
    return (
      <span
        className={`inline-flex items-center font-display font-bold uppercase tracking-[0.14em] text-[#F5F5F5] whitespace-nowrap shrink-0 ${className}`}
      >
        {BRAND_CONFIG.name}
      </span>
    );
  }

  const src =
    fallbackLevel === 0
      ? BRAND_CONFIG.assets.logoWebp
      : BRAND_CONFIG.assets.logoPng;

  return (
    <img
      src={src}
      alt={BRAND_CONFIG.assets.logoAlt}
      width={1227}
      height={549}
      decoding="async"
      fetchPriority={priority ? 'high' : 'auto'}
      referrerPolicy="no-referrer"
      onLoad={onLoad}
      onError={() => {
        if (fallbackLevel === 0) {
          setFallbackLevel(1);
        } else {
          setFallbackLevel(2);
          onError?.();
        }
      }}
      className={`block object-contain select-none shrink-0 ${HEIGHT_CLASS[size]} ${className}`}
    />
  );
};
