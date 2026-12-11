import React, { useEffect, useState } from 'react';
import { CONCEPT_LOGO_ASSETS } from '../../data/corruptionRegistry';
import { getTransparentLogoDataUrl } from '../../engine/branding/TransparentLogoLoader';
import type { ConceptId } from '../../types/brand';

interface ConceptMarkProps {
  id: ConceptId;
  sizeClassName?: string;
  className?: string;
}

/**
 * Crisp symmetrical crossed-swords emblem for Weapons SMP.
 * Metallic silver blades, dark handles, restrained amber accents, transparent background.
 * Zero shields, crowns, wings, skulls, or background boxes.
 */
export const WeaponsCrossedSwordsMark: React.FC<{ className?: string }> = ({
  className = 'w-full h-full',
}) => (
  <svg
    viewBox="0 0 64 64"
    fill="none"
    aria-hidden="true"
    className={`select-none ${className}`}
  >
    <defs>
      <linearGradient id="wp-blade-light" x1="12" y1="52" x2="54" y2="10" gradientUnits="userSpaceOnUse">
        <stop offset="0%" stopColor="#A6AEBE" />
        <stop offset="55%" stopColor="#E6EBF5" />
        <stop offset="100%" stopColor="#FFFFFF" />
      </linearGradient>
      <linearGradient id="wp-blade-shadow" x1="52" y1="52" x2="10" y2="10" gradientUnits="userSpaceOnUse">
        <stop offset="0%" stopColor="#7A8294" />
        <stop offset="60%" stopColor="#C4CBD9" />
        <stop offset="100%" stopColor="#E8ECF4" />
      </linearGradient>
    </defs>

    {/* Back Sword: Top-Left (10,10) to Bottom-Right (54,54) */}
    <g>
      {/* Blade */}
      <polygon
        points="10,10 17,11 40,34 34,40 11,17"
        fill="url(#wp-blade-shadow)"
      />
      <polygon
        points="10,10 17,11 37,31 35,33 13,13"
        fill="#ECEFF6"
        fillOpacity="0.65"
      />
      {/* Central fuller groove */}
      <line
        x1="16"
        y1="16"
        x2="35"
        y2="35"
        stroke="#484E5C"
        strokeWidth="1.6"
        strokeLinecap="square"
      />
      {/* Crossguard */}
      <polygon points="31,43 43,31 46,34 34,46" fill="#23262F" />
      <polygon points="33,41 41,33 43,35 35,43" fill="#4E5566" />
      <rect
        x="36.2"
        y="36.2"
        width="4.2"
        height="4.2"
        transform="rotate(45 38.3 38.3)"
        fill="#E0A45B"
      />
      {/* Grip */}
      <polygon points="40,44 44,40 51,47 47,51" fill="#181920" />
      <line x1="42" y1="46" x2="46" y2="42" stroke="#363945" strokeWidth="1.2" />
      <line x1="44.5" y1="48.5" x2="48.5" y2="44.5" stroke="#363945" strokeWidth="1.2" />
      {/* Pommel */}
      <polygon points="48,51 51,48 55,52 52,55" fill="#E0A45B" />
      <polygon points="49,52 52,49 54,51 51,54" fill="#F2C88B" fillOpacity="0.65" />
    </g>

    {/* Front Sword: Bottom-Left (10,54) to Top-Right (54,10) */}
    <g>
      {/* Crisp dark separation edge behind crossing intersection */}
      <polygon
        points="54,10 53,17 30,40 24,34 47,11"
        stroke="#050507"
        strokeWidth="2.2"
        strokeLinejoin="miter"
      />
      {/* Blade */}
      <polygon
        points="54,10 53,17 30,40 24,34 47,11"
        fill="url(#wp-blade-light)"
      />
      <polygon
        points="54,10 47,11 26,32 28,34 51,13"
        fill="#FFFFFF"
        fillOpacity="0.72"
      />
      {/* Central fuller groove */}
      <line
        x1="48"
        y1="16"
        x2="29"
        y2="35"
        stroke="#525868"
        strokeWidth="1.6"
        strokeLinecap="square"
      />
      {/* Crossguard */}
      <polygon points="21,31 33,43 30,46 18,34" fill="#272A34" />
      <polygon points="23,33 31,41 29,43 21,35" fill="#5A6275" />
      <rect
        x="23.6"
        y="36.2"
        width="4.2"
        height="4.2"
        transform="rotate(45 25.7 38.3)"
        fill="#E0A45B"
      />
      {/* Grip */}
      <polygon points="20,40 24,44 17,51 13,47" fill="#181920" />
      <line x1="18" y1="42" x2="22" y2="46" stroke="#363945" strokeWidth="1.2" />
      <line x1="15.5" y1="44.5" x2="19.5" y2="48.5" stroke="#363945" strokeWidth="1.2" />
      {/* Pommel */}
      <polygon points="13,48 16,51 12,55 9,52" fill="#E0A45B" />
      <polygon points="12,49 15,52 13,54 10,51" fill="#F2C88B" fillOpacity="0.65" />
    </g>
  </svg>
);

export const ConceptMark: React.FC<ConceptMarkProps> = ({
  id,
  sizeClassName = 'w-20 h-20 md:w-24 md:h-24',
  className = '',
}) => {
  const spec = CONCEPT_LOGO_ASSETS[id];
  const [resolvedSrc, setResolvedSrc] = useState<string>(spec.logoPath);

  useEffect(() => {
    if (!spec.uploaded) return;
    let alive = true;
    void getTransparentLogoDataUrl(id, spec.logoPath).then((url) => {
      if (alive) setResolvedSrc(url);
    });
    return () => {
      alive = false;
    };
  }, [id, spec.logoPath, spec.uploaded]);

  if (spec.uploaded) {
    return (
      <img
        src={resolvedSrc}
        alt={spec.title}
        className={`${sizeClassName} object-contain select-none ${className}`}
        draggable={false}
      />
    );
  }

  if (id === 'weapons') {
    return (
      <div
        className={`${sizeClassName} flex items-center justify-center ${className}`}
      >
        <WeaponsCrossedSwordsMark className="w-full h-full" />
      </div>
    );
  }

  return null;
};
