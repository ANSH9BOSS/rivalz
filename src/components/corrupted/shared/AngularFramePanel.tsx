import React from 'react';

interface AngularFramePanelProps {
  title?: string;
  subtitle?: string;
  rightMeta?: string;
  accentHex?: string;
  className?: string;
  children: React.ReactNode;
}

/**
 * Bespoke angular dark-obsidian HUD container frame with SVG chamfered outer geometry,
 * corner bracket ticks, and top rule header for the restored Corrupted SMP exhibition.
 */
export const AngularFramePanel: React.FC<AngularFramePanelProps> = ({
  title,
  subtitle,
  rightMeta,
  accentHex = '#873CFF',
  className = '',
  children,
}) => {
  return (
    <div
      className={`relative bg-[#09080F]/92 border border-white/[0.09] p-4 sm:p-5 overflow-hidden ${className}`}
    >
      {/* Chamfered Accent SVG Corner Frame */}
      <svg
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 h-full w-full"
        preserveAspectRatio="none"
        viewBox="0 0 400 300"
      >
        <polyline
          points="0,18 0,0 24,0"
          fill="none"
          stroke={accentHex}
          strokeWidth="2.2"
        />
        <polyline
          points="376,0 400,0 400,18"
          fill="none"
          stroke={accentHex}
          strokeWidth="2.2"
        />
        <polyline
          points="0,282 0,300 24,300"
          fill="none"
          stroke={accentHex}
          strokeOpacity="0.6"
          strokeWidth="2"
        />
        <polyline
          points="376,300 400,300 400,282"
          fill="none"
          stroke={accentHex}
          strokeOpacity="0.6"
          strokeWidth="2"
        />
      </svg>

      {/* Top Subtle Radial Glow Strip */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-0 top-0 h-[1px]"
        style={{
          background: `linear-gradient(90deg, ${accentHex}70 0%, rgba(255,255,255,0.08) 55%, ${accentHex}45 100%)`,
        }}
      />

      {(title || subtitle || rightMeta) && (
        <div className="relative z-10 flex items-baseline justify-between gap-2 pb-3 mb-3 border-b border-white/[0.08]">
          <div>
            {subtitle && (
              <p
                className="font-mono-tech text-[10px] uppercase tracking-[0.18em]"
                style={{ color: accentHex }}
              >
                {subtitle}
              </p>
            )}
            {title && (
              <h3 className="mt-0.5 font-display text-sm sm:text-base font-bold tracking-[-0.01em] text-[#F0EDF5]">
                {title}
              </h3>
            )}
          </div>
          {rightMeta && (
            <span className="font-mono-tech text-[10px] uppercase tracking-[0.14em] text-[#7E7A89] tabular-nums shrink-0">
              {rightMeta}
            </span>
          )}
        </div>
      )}

      <div className="relative z-10">{children}</div>
    </div>
  );
};
