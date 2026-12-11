import React, { useRef } from 'react';
import { RotateCcw } from 'lucide-react';
import {
  DRAGON_EGG_TRACKING_RULES,
  type DragonEggLocatorFrame,
} from '../dragon-egg/dragonEggLocator';

interface DragonEggChapterHudProps {
  visible: boolean;
  locatorFrame: DragonEggLocatorFrame;
  onDragYawDelta: (deltaDeg: number) => void;
  onStepYaw: (deltaDeg: number) => void;
  onResetView: () => void;
}

const BAR_TICKS = [-60, -45, -30, -15, 0, 15, 30, 45, 60] as const;

export const DragonEggChapterHud: React.FC<DragonEggChapterHudProps> = ({
  visible,
  locatorFrame,
  onDragYawDelta,
  onStepYaw,
  onResetView,
}) => {
  const dragStateRef = useRef<{ active: boolean; lastX: number }>({
    active: false,
    lastX: 0,
  });

  if (!visible) return null;

  const {
    observerYawDeg,
    relativeBearingDeg,
    barPercent,
    inForwardFov,
    clampedSide,
    alignedCenter,
    titleReveal,
    locatorReveal,
    indicatorReveal,
    interactiveReady,
  } = locatorFrame;

  const roundedYaw = Math.round(observerYawDeg);
  const roundedBearing = Math.round(relativeBearingDeg);
  const sideLabel =
    Math.abs(roundedBearing) <= 3
      ? 'Directly Ahead'
      : roundedBearing < 0
        ? `${Math.abs(roundedBearing)}° Left`
        : `${roundedBearing}° Right`;

  const isOffCenter = Math.abs(roundedYaw) > 2;

  return (
    <div className="pointer-events-none absolute inset-0 z-20 flex flex-col justify-between px-5 sm:px-8 lg:px-14 pt-[calc(64px+var(--safe-top))] sm:pt-20 pb-[max(1rem,var(--safe-bottom))] sm:pb-8">
      {/* Upper Editorial Header — Clean Typography Reveal */}
      <header
        className="max-w-lg will-change-transform transition-opacity duration-200"
        style={{
          opacity: titleReveal,
          transform: `translate3d(0, ${(1 - titleReveal) * 14}px, 0)`,
        }}
      >
        <div className="flex items-center gap-3 mb-2">
          <span className="h-[1px] w-6 bg-[#9D5CFF]" aria-hidden="true" />
          <span className="font-mono-tech text-[11px] uppercase tracking-[0.22em] text-[#B794F4]">
            Chapter 05
          </span>
        </div>

        <h2
          className="text-[clamp(2.4rem,5.4vw,4.5rem)] leading-[0.92] tracking-[-0.02em] uppercase text-[#F4F2F7]"
          style={{ fontFamily: "'Anton', var(--font-display)" }}
        >
          Dragon Egg
        </h2>

        <p className="mt-2.5 max-w-[44ch] text-xs sm:text-sm leading-relaxed text-[#A4A0AE]">
          Holding the Dragon Egg in Inventory, Offhand, or Cursor broadcasts its
          direction across a{' '}
          <span className="text-[#E9D5FF] tabular-nums">
            {DRAGON_EGG_TRACKING_RULES.transmitRangeBlocks.toLocaleString()}
          </span>
          -block range onto all players&rsquo; Locator Bars.
        </p>
      </header>

      {/* Lower Interactive Authentic Minecraft Locator Bar */}
      <section
        aria-label="Interactive Minecraft Dragon Egg Locator Bar demonstration"
        className={`w-full max-w-[540px] mx-auto space-y-2.5 ${
          interactiveReady ? 'pointer-events-auto' : 'pointer-events-none'
        }`}
        style={{
          opacity: locatorReveal,
          transform: `translate3d(0, ${(1 - locatorReveal) * 12}px, 0)`,
        }}
      >
        {/* Azimuth Readout & Reset Action */}
        <div className="flex items-center justify-between gap-4 text-[10px] sm:text-[11px] font-mono-tech uppercase tracking-[0.16em]">
          <div className="flex items-center gap-3 text-[#8E8999]">
            <span className="tabular-nums text-[#D8D4E2]">
              View {roundedYaw >= 0 ? `+${roundedYaw}°` : `${roundedYaw}°`}
            </span>
            <span className="text-[#3C3847]" aria-hidden="true">
              /
            </span>
            <span
              className="tabular-nums transition-colors duration-150"
              style={{
                color: alignedCenter
                  ? '#E9D5FF'
                  : inForwardFov
                    ? '#A855F7'
                    : '#7A7585',
              }}
            >
              {sideLabel}
            </span>
          </div>

          <button
            type="button"
            onClick={onResetView}
            disabled={!isOffCenter}
            aria-label="Reset viewing direction to Dragon Egg"
            className={`inline-flex items-center gap-1.5 min-h-[44px] sm:min-h-[32px] px-2.5 font-mono-tech text-[10px] uppercase tracking-[0.16em] transition-colors rivalz-focus ${
              isOffCenter
                ? 'text-[#E9D5FF] hover:text-[#FFFFFF] cursor-pointer'
                : 'text-[#524D5C] cursor-default'
            }`}
          >
            <RotateCcw size={12} />
            <span>Reset View</span>
          </button>
        </div>

        {/* Interactive Pixel-Art Minecraft Locator Bar */}
        <div
          role="slider"
          tabIndex={0}
          aria-label="Drag horizontally to rotate viewing direction across the Locator Bar"
          aria-valuemin={-180}
          aria-valuemax={180}
          aria-valuenow={roundedYaw}
          onKeyDown={(e) => {
            if (e.key === 'ArrowLeft') {
              e.preventDefault();
              onStepYaw(-12);
            } else if (e.key === 'ArrowRight') {
              e.preventDefault();
              onStepYaw(12);
            } else if (e.key === 'Home' || e.key === '0') {
              e.preventDefault();
              onResetView();
            }
          }}
          onPointerDown={(e) => {
            dragStateRef.current = { active: true, lastX: e.clientX };
            e.currentTarget.setPointerCapture(e.pointerId);
          }}
          onPointerMove={(e) => {
            if (!dragStateRef.current.active) return;
            const dx = e.clientX - dragStateRef.current.lastX;
            dragStateRef.current.lastX = e.clientX;
            const rect = e.currentTarget.getBoundingClientRect();
            const degPerPx = 150 / Math.max(180, rect.width);
            onDragYawDelta(dx * degPerPx);
          }}
          onPointerUp={(e) => {
            dragStateRef.current.active = false;
            if (e.currentTarget.hasPointerCapture(e.pointerId)) {
              e.currentTarget.releasePointerCapture(e.pointerId);
            }
          }}
          onPointerCancel={() => {
            dragStateRef.current.active = false;
          }}
          className="relative w-full h-11 flex items-center select-none touch-none cursor-ew-resize rivalz-focus"
        >
          {/* Authentic Recessed Minecraft Pixel Track */}
          <div
            className="pixel-art relative w-full h-[14px] bg-[#0B0A10] border-2 border-[#2C2938]"
            style={{
              boxShadow:
                'inset 0 2px 0 rgba(0,0,0,0.9), inset 0 -1px 0 rgba(255,255,255,0.06)',
            }}
          >
            {/* Subtle pixel groove ticks across ±60° Locator Bar span */}
            {BAR_TICKS.map((tickDeg) => {
              const pct = 50 + (tickDeg / 60) * 46;
              const isCenter = tickDeg === 0;
              return (
                <span
                  key={tickDeg}
                  aria-hidden="true"
                  className="absolute top-1/2 -translate-y-1/2 -translate-x-1/2"
                  style={{
                    left: `${pct}%`,
                    width: isCenter ? '2px' : '2px',
                    height: isCenter ? '10px' : '4px',
                    backgroundColor: isCenter
                      ? 'rgba(255, 255, 255, 0.42)'
                      : 'rgba(255, 255, 255, 0.14)',
                  }}
                />
              );
            })}

            {/* Dragon Egg Purple Pixel Indicator Marker */}
            <div
              aria-hidden="true"
              className="pixel-art absolute top-1/2 -translate-x-1/2 -translate-y-1/2 pointer-events-none"
              style={{
                left: `${barPercent}%`,
                opacity: indicatorReveal * (inForwardFov ? 1 : 0.48),
                transform: `translate(-50%, -50%) scale(${inForwardFov ? (alignedCenter ? 1.12 : 1) : 0.82})`,
              }}
            >
              <div className="relative flex items-center justify-center">
                {clampedSide === -1 && (
                  <span className="mr-1 font-mono-tech text-[10px] leading-none text-[#C084FC]">
                    &lsaquo;
                  </span>
                )}
                {/* Pixel-Art Dragon Egg Diamond Marker */}
                <svg
                  width="14"
                  height="16"
                  viewBox="0 0 7 8"
                  className="pixel-art block"
                >
                  <rect x="2" y="0" width="3" height="1" fill="#13081C" />
                  <rect x="1" y="1" width="1" height="2" fill="#13081C" />
                  <rect x="5" y="1" width="1" height="2" fill="#13081C" />
                  <rect x="0" y="3" width="1" height="3" fill="#13081C" />
                  <rect x="6" y="3" width="1" height="3" fill="#13081C" />
                  <rect x="1" y="6" width="1" height="1" fill="#13081C" />
                  <rect x="5" y="6" width="1" height="1" fill="#13081C" />
                  <rect x="2" y="7" width="3" height="1" fill="#13081C" />

                  <rect x="2" y="1" width="3" height="6" fill="#7E22CE" />
                  <rect x="1" y="3" width="5" height="3" fill="#9333EA" />
                  <rect x="2" y="2" width="1" height="2" fill="#E9D5FF" />
                  <rect x="3" y="4" width="2" height="2" fill="#A855F7" />
                </svg>
                {clampedSide === 1 && (
                  <span className="ml-1 font-mono-tech text-[10px] leading-none text-[#C084FC]">
                    &rsaquo;
                  </span>
                )}
              </div>
            </div>
          </div>
        </div>

        {/* Interactive Instruction & Clear Non-Live Distinction */}
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-1 text-[10px] font-mono-tech uppercase tracking-[0.14em] text-[#6B6675]">
          <span>Drag horizontally to simulate viewing direction</span>
          <span className="text-[#8E84A3]">
            Interactive Demo · Not Live Server Tracking
          </span>
        </div>
      </section>
    </div>
  );
};
