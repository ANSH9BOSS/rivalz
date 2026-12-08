import React from 'react';
import { usePerformance } from '../../engine/performance/PerformanceContext';

interface BackgroundEngineProps {
  accentHex?: string;
  showHalftone?: boolean;
}

export const BackgroundEngine: React.FC<BackgroundEngineProps> = ({
  accentHex = 'var(--theme-accent)',
  showHalftone = false,
}) => {
  const { profile } = usePerformance();

  return (
    <div
      className="pointer-events-none fixed inset-0 z-0 overflow-hidden bg-[#08080B]"
      aria-hidden="true"
    >
      {showHalftone && (
        <div
          className="absolute inset-0 opacity-20"
          style={{
            background: `radial-gradient(ellipse 65% 40% at 50% 0%, ${accentHex}16 0%, transparent 72%)`,
          }}
        />
      )}

      {profile.shaderGrain && (
        <div className="absolute inset-0 rivalz-grain opacity-45" />
      )}
    </div>
  );
};
