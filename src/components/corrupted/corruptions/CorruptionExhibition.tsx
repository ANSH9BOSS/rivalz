import React, { useCallback, useEffect, useRef, useState } from 'react';
import gsap from 'gsap';
import {
  Maximize2,
  Minimize2,
  Pause,
  Play,
  RotateCcw,
  Volume2,
  VolumeX,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import { CORRUPTION_RECONSTRUCTIONS } from '../../../data/corruptedReconstructionRegistry';
import { useAudio } from '../../../engine/audio/AudioContext';
import { usePerformance } from '../../../engine/performance/PerformanceContext';
import { AngularFramePanel } from '../shared/AngularFramePanel';
import { CorruptionDiamondCarousel } from './CorruptionDiamondCarousel';
import {
  CorruptionStage3D,
  type CorruptionRuntimeChoreography,
} from './CorruptionStage3D';

const CORRUPTIONS = CORRUPTION_RECONSTRUCTIONS;

export const CorruptionExhibition: React.FC = () => {
  const { capabilities } = usePerformance();
  const { preferences, toggleMute, playSfx } = useAudio();

  const [activeIndex, setActiveIndex] = useState(2); // Default: Ender
  const [inspectMode, setInspectMode] = useState(false);
  const [cinematicPlaying, setCinematicPlaying] = useState(false);
  const [zoomDistance, setZoomDistance] = useState(3.35);
  const [resetCounter, setResetCounter] = useState(0);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [isVisible, setIsVisible] = useState(true);

  const sectionRef = useRef<HTMLElement>(null);
  const stageContainerRef = useRef<HTMLDivElement>(null);
  const pointerRef = useRef({ x: 0, y: 0 });
  const tweenTlRef = useRef<gsap.core.Timeline | null>(null);

  const runtimeRef = useRef<CorruptionRuntimeChoreography>({
    burst: 0,
    darkenVeil: 0,
    warp: 0,
    heartbeat: 0,
    orbitSpeed: 1,
    spinBoost: 0,
  });

  const active = CORRUPTIONS[activeIndex] ?? CORRUPTIONS[0];

  useEffect(() => {
    const el = sectionRef.current;
    if (!el) return;
    const io = new IntersectionObserver(
      (entries) => setIsVisible(entries[0]?.isIntersecting ?? true),
      { threshold: 0.02 },
    );
    io.observe(el);
    return () => io.disconnect();
  }, []);

  const triggerModeChoreography = useCallback(
    (index: number) => {
      const rt = runtimeRef.current;
      tweenTlRef.current?.kill();

      if (capabilities.reducedMotion) return;

      const c = CORRUPTIONS[index] ?? CORRUPTIONS[0];
      const tl = gsap.timeline();
      tweenTlRef.current = tl;

      rt.burst = 0;
      rt.darkenVeil = 0;
      rt.warp = 0;
      rt.heartbeat = 0;
      rt.spinBoost = 0;

      if (c.id === 'darkness') {
        tl.to(rt, { darkenVeil: 0.72, duration: 0.25, ease: 'power2.in' })
          .to(rt, { burst: 0.85, duration: 0.45, ease: 'power3.out' }, 0.1)
          .to(rt, { darkenVeil: 0, burst: 0, duration: 0.55, ease: 'power2.out' }, 0.45);
      } else if (c.id === 'health') {
        tl.to(rt, { heartbeat: 1, burst: 0.5, duration: 0.3, ease: 'power2.out' })
          .to(rt, { heartbeat: 0, duration: 0.28, ease: 'power2.in' })
          .to(rt, { heartbeat: 0.8, duration: 0.24, ease: 'power2.out' })
          .to(rt, { heartbeat: 0, burst: 0, duration: 0.5, ease: 'power2.out' });
      } else if (c.id === 'ender' || c.id === 'velocity') {
        tl.to(rt, { warp: 1, burst: 1, spinBoost: Math.PI * 0.5, duration: 0.5, ease: 'expo.out' })
          .to(rt, { warp: 0, burst: 0, spinBoost: 0, duration: 0.65, ease: 'power3.out' });
      } else {
        tl.to(rt, { burst: 0.9, spinBoost: 0.75, duration: 0.42, ease: 'power3.out' })
          .to(rt, { burst: 0, spinBoost: 0, duration: 0.6, ease: 'power2.out' });
      }
    },
    [capabilities.reducedMotion],
  );

  const selectCorruption = useCallback(
    (index: number, stopCinematic = true) => {
      const normalized = ((index % CORRUPTIONS.length) + CORRUPTIONS.length) % CORRUPTIONS.length;
      if (stopCinematic) setCinematicPlaying(false);
      setActiveIndex(normalized);
      playSfx('transition');
      triggerModeChoreography(normalized);
    },
    [playSfx, triggerModeChoreography],
  );

  // Auto-cycle cinematic sequence across all 9 Corruptions
  useEffect(() => {
    if (!cinematicPlaying) return;
    const id = window.setInterval(() => {
      setActiveIndex((prev) => {
        const next = (prev + 1) % CORRUPTIONS.length;
        playSfx('transition');
        triggerModeChoreography(next);
        return next;
      });
    }, 2400);
    return () => window.clearInterval(id);
  }, [cinematicPlaying, playSfx, triggerModeChoreography]);

  useEffect(() => {
    return () => {
      tweenTlRef.current?.kill();
    };
  }, []);

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!stageContainerRef.current) return;
    const rect = stageContainerRef.current.getBoundingClientRect();
    pointerRef.current.x = ((e.clientX - rect.left) / Math.max(1, rect.width)) * 2 - 1;
    pointerRef.current.y = -(((e.clientY - rect.top) / Math.max(1, rect.height)) * 2 - 1);
  };

  const resetView = () => {
    playSfx('click');
    setInspectMode(false);
    setZoomDistance(3.35);
    setResetCounter((c) => c + 1);
  };

  const toggleFullscreen = async () => {
    playSfx('click');
    const el = stageContainerRef.current;
    if (!el) return;
    try {
      if (!document.fullscreenElement) {
        await el.requestFullscreen();
        setIsFullscreen(true);
      } else {
        await document.exitFullscreen();
        setIsFullscreen(false);
      }
    } catch {
      // ignore fullscreen restrictions inside iframe
    }
  };

  return (
    <section
      id="chapter-observatory"
      ref={sectionRef}
      aria-label="Nine Corruptions Interactive 3D Exhibition"
      className="relative border-t border-white/[0.08] bg-[#050507] py-10 md:py-14"
    >
      <div className="mx-auto max-w-[1440px] px-4 sm:px-6 lg:px-10 space-y-4">
        {/* Compact Exhibition Header */}
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3 pb-3 border-b border-white/[0.08]">
          <div>
            <p className="font-mono-tech text-[11px] uppercase tracking-[0.22em] text-[#873CFF]">
              Nine Corruptions · 3D Extruded Archive
            </p>
            <h2 className="mt-1 font-display text-2xl md:text-3xl font-bold tracking-[-0.02em] text-[#F0EDF5]">
              Corrupted Artifacts Exhibition
            </h2>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => {
                playSfx('click');
                setCinematicPlaying((v) => !v);
              }}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-[11px] font-mono-tech uppercase tracking-[0.14em] border transition-colors rivalz-focus ${
                cinematicPlaying
                  ? 'bg-[#191229] text-[#F0EDF5] border-[#873CFF]'
                  : 'bg-[#09080F] text-[#A8A3B3] border-white/[0.12] hover:text-[#F0EDF5] hover:border-white/[0.25]'
              }`}
            >
              {cinematicPlaying ? <Pause size={12} /> : <Play size={12} />}
              <span>{cinematicPlaying ? 'Pause Sequence' : 'Play Cinematic'}</span>
            </button>

            <button
              type="button"
              onClick={toggleMute}
              aria-label={preferences.muted ? 'Enable Audio' : 'Mute Audio'}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-[11px] font-mono-tech uppercase tracking-[0.14em] border border-white/[0.12] bg-[#09080F] text-[#A8A3B3] hover:text-[#F0EDF5] hover:border-white/[0.25] transition-colors rivalz-focus"
            >
              {preferences.muted ? <VolumeX size={12} /> : <Volume2 size={12} />}
              <span>{preferences.muted ? 'Audio Off' : 'Audio On'}</span>
            </button>
          </div>
        </div>

        {/* Restored 3-Column Architectural Exhibition */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-stretch">
          {/* LEFT HUD PANEL (3 cols) */}
          <div className="lg:col-span-3 flex flex-col gap-4">
            <AngularFramePanel
              subtitle={`Corruption ${String(activeIndex + 1).padStart(2, '0')} / 09`}
              title={active.name}
              rightMeta={active.epithet}
              accentHex={active.accentHex}
              className="flex-1 flex flex-col justify-between"
            >
              <div className="space-y-4">
                <div className="flex items-center gap-3 pb-3 border-b border-white/[0.08]">
                  <div
                    className="p-2.5 bg-[#050507] border"
                    style={{ borderColor: `${active.accentHex}66` }}
                  >
                    <img
                      src={active.iconPath}
                      alt={`${active.name} original icon`}
                      width={24}
                      height={24}
                      className="pixel-art w-10 h-10 select-none"
                    />
                  </div>
                  <div>
                    <p className="font-mono-tech text-[10px] uppercase tracking-[0.16em] text-[#7E7A89]">
                      Original Texture
                    </p>
                    <p className="font-mono-tech text-xs text-[#F0EDF5] tabular-nums">
                      24×24 Extruded Mesh
                    </p>
                  </div>
                </div>

                <div className="space-y-1.5">
                  <p className="font-mono-tech text-[10px] uppercase tracking-[0.16em] text-[#726E7C]">
                    Atmospheric Resonance
                  </p>
                  <p className="text-sm text-[#D6D2E0] leading-relaxed">
                    {active.atmosphereSummary}
                  </p>
                </div>

                <div className="pt-3 border-t border-white/[0.08] space-y-2 text-xs">
                  <p className="font-mono-tech text-[10px] uppercase tracking-[0.16em] text-[#726E7C]">
                    Passive & Negative Governance
                  </p>
                  <p className="text-[#B8B4C4] leading-relaxed">
                    {active.verifiedMechanics.passiveNote}
                  </p>
                  <p className="text-[#8E8B98] leading-relaxed">
                    {active.verifiedMechanics.negativesNote}
                  </p>
                </div>
              </div>
            </AngularFramePanel>
          </div>

          {/* CENTER 3D ARTIFACT STAGE (6 cols) */}
          <div className="lg:col-span-6 flex flex-col">
            <div
              ref={stageContainerRef}
              onPointerMove={handlePointerMove}
              onPointerLeave={() => {
                pointerRef.current.x = 0;
                pointerRef.current.y = 0;
              }}
              className={`relative w-full h-[360px] sm:h-[420px] lg:h-[455px] border bg-[#050507] overflow-hidden select-none ${
                inspectMode ? 'cursor-grab active:cursor-grabbing' : 'cursor-default'
              }`}
              style={{ borderColor: `${active.accentHex}45` }}
            >
              <CorruptionStage3D
                corruptions={CORRUPTIONS}
                activeIndex={activeIndex}
                isVisible={isVisible}
                inspectMode={inspectMode}
                zoomDistance={zoomDistance}
                resetCounter={resetCounter}
                isMobile={capabilities.isMobileViewport}
                isSoftwareGl={capabilities.isSoftwareGl}
                reducedMotion={capabilities.reducedMotion}
                pointerRef={pointerRef}
                runtimeRef={runtimeRef}
              />

              {/* Center Stage Floating Top Label */}
              <div className="pointer-events-none absolute top-3.5 left-4 right-4 z-10 flex items-center justify-between">
                <span className="font-mono-tech text-[10px] uppercase tracking-[0.2em] text-[#9A96A3]">
                  {inspectMode ? '360° Free Inspection' : 'Interactive 3D Specimen'}
                </span>
                <span
                  className="font-mono-tech text-[10px] uppercase tracking-[0.18em]"
                  style={{ color: active.accentHex }}
                >
                  {active.name}
                </span>
              </div>

              {/* Stage Control Toolbar (Bottom Overlay inside Canvas Frame) */}
              <div className="absolute bottom-3 left-3 right-3 z-20 flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => {
                      playSfx('click');
                      setInspectMode((v) => !v);
                    }}
                    className={`px-3 py-1.5 text-[10px] font-mono-tech uppercase tracking-[0.15em] border transition-colors rivalz-focus ${
                      inspectMode
                        ? 'bg-[#873CFF] text-[#F0EDF5] border-[#873CFF]'
                        : 'bg-[#08070D]/90 text-[#F0EDF5] border-white/[0.18] hover:border-[#873CFF]'
                    }`}
                  >
                    {inspectMode ? 'Exit 360° Inspect' : '360° Inspect'}
                  </button>

                  <button
                    type="button"
                    onClick={resetView}
                    aria-label="Reset camera view"
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 text-[10px] font-mono-tech uppercase tracking-[0.14em] bg-[#08070D]/90 text-[#A8A3B3] border border-white/[0.16] hover:text-[#F0EDF5] hover:border-white/[0.3] transition-colors rivalz-focus"
                  >
                    <RotateCcw size={11} />
                    <span>Reset</span>
                  </button>
                </div>

                <div className="flex items-center gap-1 bg-[#08070D]/90 border border-white/[0.16] px-1.5 py-1">
                  <button
                    type="button"
                    onClick={() => setZoomDistance((z) => Math.max(2.15, z - 0.3))}
                    aria-label="Zoom in"
                    className="p-1 text-[#A8A3B3] hover:text-[#F0EDF5]"
                  >
                    <ZoomIn size={13} />
                  </button>
                  <button
                    type="button"
                    onClick={() => setZoomDistance((z) => Math.min(4.45, z + 0.3))}
                    aria-label="Zoom out"
                    className="p-1 text-[#A8A3B3] hover:text-[#F0EDF5]"
                  >
                    <ZoomOut size={13} />
                  </button>
                  <button
                    type="button"
                    onClick={() => void toggleFullscreen()}
                    aria-label="Toggle fullscreen stage"
                    className="p-1 text-[#A8A3B3] hover:text-[#F0EDF5]"
                  >
                    {isFullscreen ? <Minimize2 size={13} /> : <Maximize2 size={13} />}
                  </button>
                </div>
              </div>
            </div>
          </div>

          {/* RIGHT HUD PANEL (3 cols) — Confirmed Active Plugin Mechanics */}
          <div className="lg:col-span-3 flex flex-col gap-4">
            <AngularFramePanel
              subtitle="Verified Plugin Mechanics"
              title={active.verifiedMechanics.activationCommand}
              rightMeta="At +2 Watts"
              accentHex={active.accentHex}
              className="flex-1 flex flex-col justify-between"
            >
              <div className="space-y-4">
                <div className="grid grid-cols-2 gap-3 pb-3 border-b border-white/[0.08]">
                  <div>
                    <p className="font-mono-tech text-[10px] uppercase tracking-[0.14em] text-[#726E7C]">
                      Cooldown
                    </p>
                    <p className="mt-1 font-mono-tech text-xl font-bold text-[#F0EDF5] tabular-nums">
                      {active.verifiedMechanics.cooldown}
                    </p>
                  </div>

                  {active.verifiedMechanics.duration && (
                    <div>
                      <p className="font-mono-tech text-[10px] uppercase tracking-[0.14em] text-[#726E7C]">
                        Duration
                      </p>
                      <p className="mt-1 font-mono-tech text-sm font-semibold text-[#F0EDF5] tabular-nums leading-tight">
                        {active.verifiedMechanics.duration}
                      </p>
                    </div>
                  )}
                </div>

                <div>
                  <p className="font-mono-tech text-[10px] uppercase tracking-[0.14em] text-[#726E7C] mb-1.5">
                    Configured Parameters
                  </p>
                  <ul className="space-y-1.5 text-xs font-mono-tech text-[#E2DFEB]">
                    {active.verifiedMechanics.configuredParams.map((param) => (
                      <li
                        key={param}
                        className="px-2.5 py-1.5 bg-[#050507] border border-white/[0.08]"
                      >
                        {param}
                      </li>
                    ))}
                  </ul>
                </div>
              </div>

              <p className="mt-4 pt-3 border-t border-white/[0.08] text-[11px] text-[#7E7A89] leading-relaxed">
                {active.verifiedMechanics.configurationDisclaimer}
              </p>
            </AngularFramePanel>
          </div>
        </div>

        {/* Bottom Restored Diamond Selector Carousel with Upright 24x24 Pixel Icons */}
        <div className="pt-2 border-t border-white/[0.08]">
          <CorruptionDiamondCarousel
            corruptions={CORRUPTIONS}
            activeIndex={activeIndex}
            onSelect={(idx) => selectCorruption(idx, true)}
          />
        </div>
      </div>
    </section>
  );
};
