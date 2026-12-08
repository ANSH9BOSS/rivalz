import React, { useEffect, useRef, useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { AnimatePresence, motion } from 'motion/react';
import { Check, Copy, Monitor, Volume2, VolumeX, X } from 'lucide-react';
import { BRAND_CONFIG } from '../../config/brand';
import { MOTION_PERSONALITIES } from '../../design-system/motion/motionConfig';
import { useAudio } from '../../engine/audio/AudioContext';
import { usePerformance } from '../../engine/performance/PerformanceContext';
import { useRouteTransition } from '../../engine/transitions/TransitionContext';
import { useCopyServerIp } from '../../hooks/useCopyServerIp';
import type { QualityLevel } from '../../types/brand';
import { RivalzLogo } from '../brand/RivalzLogo';
import { ArrowDiagonalIcon } from '../ui/Icons';

interface FullscreenMenuProps {
  open: boolean;
  onClose: () => void;
  onDiscordClick: () => void;
}

const GRAPHICS_OPTIONS: Array<{
  id: QualityLevel | 'auto';
  label: string;
}> = [
  { id: 'auto', label: 'Automatic' },
  { id: 'ultra', label: 'Ultra — 4K Cinematic' },
  { id: 'high', label: 'High' },
  { id: 'balanced', label: 'Balanced' },
  { id: 'low', label: 'Performance' },
];

const MENU_ENTRIES = [
  { path: '/', label: 'Home', tag: 'Semi-private Minecraft SMP' },
  { path: '/concepts', label: 'Concepts', tag: 'Corrupted · Ranked · Weapons' },
  { path: '/rules', label: 'Rules', tag: 'Conduct & 10-player team limit' },
  { path: '/apply', label: 'Apply', tag: 'Request SMP membership' },
  {
    path: '/kit-rules',
    label: 'Kit Rules',
    tag: 'Maces unlimited under approved kit rules',
  },
  { path: '/recipes', label: 'Recipes', tag: 'Custom crafting schematics' },
  { path: '/status', label: 'Server Status', tag: 'play.rivalzsmp.fun' },
  { path: '/support', label: 'Support', tag: 'Player assistance' },
  { path: '/changelog', label: 'Changelog', tag: 'Release notes' },
];

export const FullscreenMenu: React.FC<FullscreenMenuProps> = ({
  open,
  onClose,
  onDiscordClick,
}) => {
  const { pathname } = useLocation();
  const {
    capabilities,
    qualityLevel,
    manualOverride,
    setManualOverride,
  } = usePerformance();
  const { preferences, toggleMute, playSfx } = useAudio();
  const { navigateWithTransition } = useRouteTransition();
  const { serverAddress, copied, copyIp } = useCopyServerIp();
  const [hoveredIndex, setHoveredIndex] = useState<number>(0);
  const closeBtnRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (!open) return;
    playSfx('menu-open');
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    closeBtnRef.current?.focus();

    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener('keydown', onKey);
    };
  }, [open, onClose, playSfx]);

  const handleMenuNavigate = (
    e: React.MouseEvent<HTMLAnchorElement>,
    targetPath: string,
  ) => {
    if (
      e.metaKey ||
      e.ctrlKey ||
      e.shiftKey ||
      e.altKey ||
      e.button !== 0
    ) {
      return;
    }
    e.preventDefault();
    // Single continuous sequence: shutters close over menu -> menu closes cleanly -> route swaps -> reveal -> navbar returns
    navigateWithTransition(targetPath, {
      fromMenu: true,
      closeMenu: onClose,
    });
  };

  const activeEntry = MENU_ENTRIES[hoveredIndex] || MENU_ENTRIES[0];
  const spec = MOTION_PERSONALITIES.luxury;
  const reduced = capabilities.reducedMotion;

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          key="fullscreen-menu"
          role="dialog"
          aria-modal="true"
          aria-label="Rivalz SMP navigation menu"
          initial={
            reduced
              ? { opacity: 0 }
              : {
                  opacity: 0,
                  clipPath: 'polygon(0 0, 100% 0, 100% 0%, 0 0%)',
                }
          }
          animate={
            reduced
              ? { opacity: 1 }
              : {
                  opacity: 1,
                  clipPath: 'polygon(0 0, 100% 0, 100% 100%, 0 100%)',
                }
          }
          exit={
            reduced
              ? { opacity: 0 }
              : {
                  opacity: 0,
                  clipPath: 'polygon(0 0, 100% 0, 100% 0%, 0 0%)',
                }
          }
          transition={{
            duration: reduced ? 0.01 : 0.38,
            ease: spec.ease,
          }}
          className="fixed inset-0 z-[80] overflow-y-auto bg-[#08070B] text-[#F4F2F7]"
          style={{
            backgroundImage:
              'radial-gradient(ellipse 60% 38% at 75% 22%, rgba(132, 41, 232, 0.08) 0%, transparent 70%)',
          }}
        >
          {/* Subtle top violet accent rule */}
          <motion.div
            aria-hidden="true"
            initial={{ scaleX: 0 }}
            animate={{ scaleX: 1 }}
            exit={{ scaleX: 0 }}
            transition={{ duration: reduced ? 0.01 : 0.45, ease: spec.ease }}
            className="h-[1.5px] w-full bg-gradient-to-r from-transparent via-[#8429E8] to-transparent origin-center"
          />

          <div className="mx-auto flex min-h-[calc(100%-2px)] max-w-[1360px] flex-col justify-between px-5 py-6 md:px-10 md:py-8">
            <div className="flex items-center justify-between pb-5 border-b border-white/[0.08]">
              <Link
                to="/"
                onClick={(e) => handleMenuNavigate(e, '/')}
                className="rivalz-focus transition-opacity duration-200 hover:opacity-90"
              >
                <RivalzLogo size="nav" />
              </Link>

              <button
                ref={closeBtnRef}
                type="button"
                onClick={() => {
                  playSfx('click');
                  onClose();
                }}
                data-cursor="clickable"
                aria-label="Close navigation menu"
                className="inline-flex items-center gap-2 px-3.5 py-2 text-sm font-medium text-[#F4F2F7] border border-white/15 hover:border-[#8429E8] transition-colors min-h-[40px] rivalz-focus"
              >
                <X size={15} />
                <span>Close</span>
              </button>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-12 gap-12 py-8 md:py-12 items-end">
              <nav
                aria-label="Site directory"
                className="lg:col-span-8 flex flex-col"
              >
                {MENU_ENTRIES.map((entry, idx) => {
                  const active =
                    entry.path === '/'
                      ? pathname === '/'
                      : pathname.startsWith(entry.path);
                  const isHovered = hoveredIndex === idx;

                  return (
                    <motion.div
                      key={entry.path}
                      initial={reduced ? false : { opacity: 0, y: 14 }}
                      animate={{ opacity: 1, y: 0 }}
                      transition={{
                        duration: reduced ? 0.01 : 0.34,
                        delay: reduced ? 0 : 0.06 + idx * 0.024,
                        ease: spec.ease,
                      }}
                    >
                      <Link
                        to={entry.path}
                        onClick={(e) => handleMenuNavigate(e, entry.path)}
                        onMouseEnter={() => {
                          setHoveredIndex(idx);
                          playSfx('hover');
                        }}
                        onFocus={() => setHoveredIndex(idx)}
                        data-cursor="navigation"
                        className="group flex items-baseline justify-between border-b border-white/[0.08] py-3 transition-colors hover:border-[#8429E8]/60 rivalz-focus"
                      >
                        <div className="flex items-baseline gap-5">
                          <span className="font-mono-tech text-xs text-[#726E7C] tabular-nums">
                            {String(idx + 1).padStart(2, '0')}
                          </span>
                          <span
                            className={`font-display text-2xl sm:text-3xl md:text-[34px] font-bold tracking-[-0.02em] transition-transform duration-200 ${
                              isHovered ? 'translate-x-1.5' : ''
                            } ${
                              active
                                ? 'text-[#8429E8]'
                                : 'text-[#F4F2F7] group-hover:text-[#F4F2F7]'
                            }`}
                          >
                            {entry.label}
                          </span>
                        </div>
                        <ArrowDiagonalIcon
                          size={15}
                          className={`transition-transform duration-200 ${
                            isHovered
                              ? 'text-[#F4F2F7] translate-x-0.5 -translate-y-0.5'
                              : 'text-[#726E7C]'
                          }`}
                        />
                      </Link>
                    </motion.div>
                  );
                })}
              </nav>

              <div className="hidden lg:flex lg:col-span-4 flex-col justify-end gap-8 pl-10 border-l border-white/[0.08] pb-2">
                <div className="space-y-2">
                  <p className="text-sm font-medium text-[#F4F2F7]">
                    {activeEntry.label}
                  </p>
                  <p className="text-sm text-[#A4A0AC] leading-relaxed">
                    {activeEntry.tag}
                  </p>
                </div>

                <div className="space-y-4">
                  <div className="flex items-center justify-between gap-4 border-b border-white/[0.08] pb-3">
                    <span className="font-mono-tech text-xs text-[#A4A0AC]">
                      {serverAddress}
                    </span>
                    <button
                      type="button"
                      onClick={() => void copyIp()}
                      data-cursor="copy"
                      className={`inline-flex items-center gap-1.5 text-xs font-medium transition-colors rivalz-focus ${
                        copied
                          ? 'text-[#A855F7]'
                          : 'text-[#F4F2F7] hover:text-[#8429E8]'
                      }`}
                    >
                      {copied ? <Check size={13} /> : <Copy size={13} />}
                      <span>{copied ? 'Copied' : 'Copy IP'}</span>
                    </button>
                  </div>

                  <div className="flex items-center justify-between gap-4 border-b border-white/[0.08] pb-3">
                    <span className="text-xs text-[#A4A0AC]">Sound</span>
                    <button
                      type="button"
                      onClick={toggleMute}
                      data-cursor="clickable"
                      className="inline-flex items-center gap-2 text-xs font-medium text-[#F4F2F7] hover:text-[#8429E8] transition-colors rivalz-focus"
                    >
                      {preferences.muted ? (
                        <VolumeX size={14} />
                      ) : (
                        <Volume2 size={14} />
                      )}
                      <span>{preferences.muted ? 'Muted' : 'Enabled'}</span>
                    </button>
                  </div>

                  <div className="space-y-2.5 border-b border-white/[0.08] pb-3">
                    <div className="flex items-center justify-between gap-3">
                      <span className="inline-flex items-center gap-1.5 text-xs text-[#A4A0AC]">
                        <Monitor size={13} />
                        <span>Graphics</span>
                      </span>
                      <span className="text-[11px] font-mono-tech uppercase tracking-[0.06em] text-[#726E7C]">
                        {qualityLevel === 'ultra' ? 'Ultra 4K' : qualityLevel}
                      </span>
                    </div>
                    <div
                      role="group"
                      aria-label="Graphics quality preset"
                      className="flex flex-wrap gap-1.5"
                    >
                      {GRAPHICS_OPTIONS.map((opt) => {
                        const selected = manualOverride === opt.id;
                        return (
                          <button
                            key={opt.id}
                            type="button"
                            onClick={() => {
                              playSfx('click');
                              setManualOverride(opt.id);
                            }}
                            data-cursor="clickable"
                            aria-pressed={selected}
                            className={`px-2.5 py-1 text-[11px] font-medium border transition-colors rivalz-focus ${
                              selected
                                ? 'border-[#8429E8] text-[#FFFFFF] bg-[#8429E8]/15'
                                : 'border-white/[0.1] text-[#A4A0AC] hover:border-white/25 hover:text-[#F4F2F7]'
                            }`}
                          >
                            {opt.label}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                </div>
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-4 pt-5 border-t border-white/[0.08] text-xs">
              <div className="flex flex-wrap items-center gap-6">
                {BRAND_CONFIG.discordInviteUrl ? (
                  <a
                    href={BRAND_CONFIG.discordInviteUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="font-medium text-[#F4F2F7] hover:text-[#8429E8] transition-colors rivalz-focus"
                  >
                    Join Discord
                  </a>
                ) : (
                  <button
                    type="button"
                    onClick={() => {
                      onClose();
                      onDiscordClick();
                    }}
                    className="font-medium text-[#F4F2F7] hover:text-[#8429E8] transition-colors rivalz-focus"
                  >
                    Join Discord
                  </button>
                )}

                <button
                  type="button"
                  onClick={toggleMute}
                  className="lg:hidden inline-flex items-center gap-1.5 text-[#A4A0AC] hover:text-[#F4F2F7]"
                >
                  {preferences.muted ? (
                    <VolumeX size={13} />
                  ) : (
                    <Volume2 size={13} />
                  )}
                  <span>{preferences.muted ? 'Sound Off' : 'Sound On'}</span>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    playSfx('click');
                    const curIdx = GRAPHICS_OPTIONS.findIndex(
                      (o) => o.id === manualOverride,
                    );
                    const next =
                      GRAPHICS_OPTIONS[(curIdx + 1) % GRAPHICS_OPTIONS.length];
                    setManualOverride(next.id);
                  }}
                  className="lg:hidden inline-flex items-center gap-1.5 text-[#A4A0AC] hover:text-[#F4F2F7]"
                >
                  <Monitor size={13} />
                  <span>
                    {GRAPHICS_OPTIONS.find((o) => o.id === manualOverride)?.label ||
                      'Automatic'}
                  </span>
                </button>
              </div>

              <Link
                to="/dashboard"
                onClick={(e) => handleMenuNavigate(e, '/dashboard')}
                className="text-[#726E7C] hover:text-[#F4F2F7] transition-colors rivalz-focus"
              >
                Staff Dashboard
              </Link>
            </div>
          </div>
        </motion.div>
      )}
    </AnimatePresence>
  );
};
