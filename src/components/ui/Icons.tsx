import React from 'react';

interface IconProps {
  className?: string;
  size?: number;
}

/**
 * Pixel-authentic Minecraft crystal shard icon paired with minimal architectural stroke weight.
 */
export const PixelCrystalIcon: React.FC<IconProps> = ({
  className = '',
  size = 18,
}) => (
  <svg
    width={size}
    height={size}
    viewBox="0 0 16 16"
    fill="none"
    className={className}
    aria-hidden="true"
  >
    <path
      d="M7 1H9V3H11V6H12V10H10V13H9V15H7V13H6V10H4V6H5V3H7V1Z"
      stroke="currentColor"
      strokeWidth="1.2"
    />
    <rect x="7" y="5" width="2" height="6" fill="currentColor" fillOpacity="0.45" />
  </svg>
);

export const PixelBladeIcon: React.FC<IconProps> = ({
  className = '',
  size = 18,
}) => (
  <svg
    width={size}
    height={size}
    viewBox="0 0 16 16"
    fill="none"
    className={className}
    aria-hidden="true"
  >
    <path
      d="M13 2H10V4H8V6H6V8H4V7H2V9H4V11H2V14H5V12H7V14H9V12H8V10H10V8H12V6H14V3H13V2Z"
      stroke="currentColor"
      strokeWidth="1.15"
    />
  </svg>
);

export const PixelCrownIcon: React.FC<IconProps> = ({
  className = '',
  size = 18,
}) => (
  <svg
    width={size}
    height={size}
    viewBox="0 0 16 16"
    fill="none"
    className={className}
    aria-hidden="true"
  >
    <path
      d="M2 12V5L5 8L8 4L11 8L14 5V12H2Z"
      stroke="currentColor"
      strokeWidth="1.25"
      strokeLinejoin="miter"
    />
    <line x1="2" y1="14" x2="14" y2="14" stroke="currentColor" strokeWidth="1.25" />
  </svg>
);

export const ArrowDiagonalIcon: React.FC<IconProps> = ({
  className = '',
  size = 16,
}) => (
  <svg
    width={size}
    height={size}
    viewBox="0 0 16 16"
    fill="none"
    className={className}
    aria-hidden="true"
  >
    <path
      d="M4.5 11.5L11.5 4.5M11.5 4.5H5.5M11.5 4.5V10.5"
      stroke="currentColor"
      strokeWidth="1.35"
      strokeLinecap="square"
    />
  </svg>
);
