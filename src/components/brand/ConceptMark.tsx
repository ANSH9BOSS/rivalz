import React, { useState } from 'react';
import { CONCEPT_LOGO_ASSETS } from '../../data/corruptionRegistry';
import type { ConceptId } from '../../types/brand';

interface ConceptMarkProps {
  id: ConceptId;
  className?: string;
  sizeClassName?: string;
}

/**
 * Shared Official Concept Identity Mark used across Showcase, FullscreenMenu spatial stage,
 * Destination Concept pages, and the Shared-Element Transition Engine.
 */
export const ConceptMark: React.FC<ConceptMarkProps> = ({
  id,
  className = '',
  sizeClassName = 'w-24 h-24 md:w-28 md:h-28',
}) => {
  const [logoError, setLogoError] = useState(false);
  const spec = CONCEPT_LOGO_ASSETS[id];

  if (spec.uploaded && !logoError) {
    return (
      <img
        src={spec.logoPath}
        alt={`${spec.title} official logo`}
        draggable={false}
        decoding="async"
        onError={() => setLogoError(true)}
        className={`object-contain select-none ${sizeClassName} ${className}`}
        style={{
          filter: `drop-shadow(0 14px 28px ${spec.palette.accent}42)`,
        }}
      />
    );
  }

  if (id === 'corrupted') {
    return (
      <svg
        viewBox="0 0 120 120"
        className={`${sizeClassName} drop-shadow-[0_12px_28px_rgba(135,60,255,0.28)] ${className}`}
        aria-hidden="true"
      >
        <polygon
          points="60,8 96,44 82,110 60,96 38,110 24,44"
          fill="#101014"
          stroke={spec.palette.accent}
          strokeWidth="2"
        />
        <polygon
          points="60,20 82,46 71,94 60,84 49,94 38,46"
          fill={spec.palette.accent}
          fillOpacity="0.22"
          stroke="#F0EDF5"
          strokeOpacity="0.5"
          strokeWidth="1.2"
        />
        <line
          x1="60"
          y1="8"
          x2="60"
          y2="96"
          stroke="#F0EDF5"
          strokeOpacity="0.35"
          strokeWidth="1"
        />
        <polygon points="60,42 70,56 60,72 50,56" fill={spec.palette.accent} />
      </svg>
    );
  }

  if (id === 'ranked') {
    return (
      <svg
        viewBox="0 0 120 120"
        className={`${sizeClassName} drop-shadow-[0_12px_28px_rgba(226,230,239,0.2)] ${className}`}
        aria-hidden="true"
      >
        <polygon
          points="24,20 96,20 92,72 60,108 28,72"
          fill="#14171F"
          stroke="#E2E6EF"
          strokeWidth="2"
        />
        <polygon
          points="36,30 84,30 81,66 60,92 39,66"
          fill="#FFFFFF"
          fillOpacity="0.08"
          stroke="#9CA3B2"
          strokeWidth="1.2"
        />
        <polyline
          points="42,50 51,38 60,48 69,38 78,50"
          fill="none"
          stroke="#FFFFFF"
          strokeWidth="2.2"
          strokeLinejoin="miter"
        />
        <line
          x1="60"
          y1="52"
          x2="60"
          y2="88"
          stroke="#E2E6EF"
          strokeOpacity="0.55"
          strokeWidth="1.4"
        />
      </svg>
    );
  }

  return (
    <svg
      viewBox="0 0 120 120"
      className={`${sizeClassName} drop-shadow-[0_12px_28px_rgba(255,107,36,0.26)] ${className}`}
      aria-hidden="true"
    >
      <polygon
        points="60,10 72,26 68,84 60,94 52,84 48,26"
        fill="#171313"
        stroke="#6B6565"
        strokeWidth="2"
      />
      <polygon
        points="60,16 64,28 62,78 60,84"
        fill={spec.palette.accent}
        fillOpacity="0.85"
      />
      <rect
        x="32"
        y="78"
        width="56"
        height="7"
        fill="#241F1F"
        stroke="#FF6B24"
        strokeWidth="1.5"
      />
      <rect
        x="55"
        y="85"
        width="10"
        height="22"
        fill="#171313"
        stroke="#6B6565"
        strokeWidth="1.5"
      />
    </svg>
  );
};
