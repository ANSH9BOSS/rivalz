import React, { useEffect, useRef, useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { AnimatePresence, motion } from 'motion/react';
import { Check, Copy, Volume2, VolumeX, X } from 'lucide-react';
import { BRAND_CONFIG } from '../../config/brand';
import { MOTION_PERSONALITIES } from '../../design-system/motion/motionConfig';
import { useAudio } from '../../engine/audio/AudioContext';
import { usePerformance } from '../../engine/performance/PerformanceContext';
import { useCopyServerIp } from '../../hooks/useCopyServerIp';
import { RivalzLogo } from '../brand/RivalzLogo';
import { ArrowDiagonalIcon } from '../ui/Icons';

interface FullscreenMenuProps {
  open: boolean;
  onClose: () => void;
  onDiscordClick: () => void;
}

const MENU_ENTRIES = [
  { path: '/', label: 'Home', tag: 'Semi-private Minecraft SMP' },
  { path: '/concepts', label: 'Concepts', tag: 'Corrupted · Ranked · Weapons' },
  { path: '/rules', label: 'Rules', tag: 'Conduct & 10-player team limit' },
  { path: '/apply', label: 'Apply', tag: 'Request SMP membership' },
  { path: '/kit-rules', label: 'Kit Rules', tag: 'Maces unlimited under approved kit rules' },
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
  const { capabilities } = usePerformance();
  const { preferences, toggleMute, playSfx } = useAudio();
  const { serverAddress, copied, copyIp } = useCopyServerIp();
  const [hoveredIndex, setHoveredIndex] = useState<number>(0);
  const closeBtnRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (!open) return;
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
  }, [open, onClose]);

  const activeEntry = MENU_ENTRIES[hoveredIndex] || MENU_ENTRIES[0];
  const spec = MOTION_PERSONALITIES.luxury;

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          key="fullscreen-menu"
          role="dialog"
          aria-modal="true"
          aria-label="Rivalz SMP navigation menu"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{
            duration: capabilities.reducedMotion ? 0.01 : 0.28,
            ease: spec.ease,
          }}
          className="fixed inset-0 z-[80] overflow-y-auto bg-[#08080B] text-[#F5F4F7]"
        >
          <div className="mx-auto flex min-h-full max-w-[1360px] flex-col justify-between px-5 py-6 md:px-10 md:py-8">
            <div className="flex items-center justify-between pb-5 border-b border-white/[0.08]">
              <Link
                to="/"
                onClick={onClose}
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
                className="inline-flex items-center gap-2 px-3.5 py-2 text-sm font-medium text-[#F5F4F7] border border-white/15 hover:border-[#8B32E8] transition-colors min-h-[40px] rivalz-focus"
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
                    <Link
                      key={entry.path}
                      to={entry.path}
                      onClick={() => {
                        playSfx('transition');
                        onClose();
                      }}
                      onMouseEnter={() => {
                        setHoveredIndex(idx);
                        playSfx('hover');
                      }}
                      onFocus={() => setHoveredIndex(idx)}
                      data-cursor="navigation"
                      className="group flex items-baseline justify-between border-b border-white/[0.08] py-3 transition-colors hover:border-[#8B32E8]/60 rivalz-focus"
                    >
                      <div className="flex items-baseline gap-5">
                        <span className="font-mono-tech text-xs text-[#76737D] tabular-nums">
                          {String(idx + 1).padStart(2, '0')}
                        </span>
                        <span
                          className={`font-display text-3xl sm:text-4xl font-bold tracking-tight transition-transform duration-200 ${
                            isHovered ? 'translate-x-1.5' : ''
                          } ${
                            active
                              ? 'text-[#8B32E8]'
                              : 'text-[#F5F4F7] group-hover:text-[#F5F4F7]'
                          }`}
                        >
                          {entry.label}
                        </span>
                      </div>
                      <ArrowDiagonalIcon
                        size={15}
                        className={`transition-transform duration-200 ${
                          isHovered
                            ? 'text-[#F5F4F7] translate-x-0.5 -translate-y-0.5'
                            : 'text-[#76737D]'
                        }`}
                      />
                    </Link>
                  );
                })}
              </nav>

              <div className="hidden lg:flex lg:col-span-4 flex-col justify-end gap-8 pl-10 border-l border-white/[0.08] pb-2">
                <div className="space-y-2">
                  <p className="text-sm font-medium text-[#F5F4F7]">
                    {activeEntry.label}
                  </p>
                  <p className="text-sm text-[#A3A0AA] leading-relaxed">
                    {activeEntry.tag}
                  </p>
                </div>

                <div className="space-y-4">
                  <div className="flex items-center justify-between gap-4 border-b border-white/[0.08] pb-3">
                    <span className="font-mono-tech text-xs text-[#A3A0AA]">
                      {serverAddress}
                    </span>
                    <button
                      type="button"
                      onClick={() => void copyIp()}
                      data-cursor="copy"
                      className="inline-flex items-center gap-1.5 text-xs font-medium text-[#F5F4F7] hover:text-[#8B32E8] rivalz-focus"
                    >
                      {copied ? <Check size={13} /> : <Copy size={13} />}
                      <span>{copied ? 'Copied' : 'Copy IP'}</span>
                    </button>
                  </div>

                  <div className="flex items-center justify-between gap-4 border-b border-white/[0.08] pb-3">
                    <span className="text-xs text-[#A3A0AA]">Sound</span>
                    <button
                      type="button"
                      onClick={toggleMute}
                      data-cursor="clickable"
                      className="inline-flex items-center gap-2 text-xs font-medium text-[#F5F4F7] hover:text-[#8B32E8] rivalz-focus"
                    >
                      {preferences.muted ? (
                        <VolumeX size={14} />
                      ) : (
                        <Volume2 size={14} />
                      )}
                      <span>{preferences.muted ? 'Muted' : 'Enabled'}</span>
                    </button>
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
                    className="font-medium text-[#F5F4F7] hover:text-[#8B32E8] rivalz-focus"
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
                    className="font-medium text-[#F5F4F7] hover:text-[#8B32E8] rivalz-focus"
                  >
                    Join Discord
                  </button>
                )}

                <button
                  type="button"
                  onClick={toggleMute}
                  className="lg:hidden inline-flex items-center gap-1.5 text-[#A3A0AA] hover:text-[#F5F4F7]"
                >
                  {preferences.muted ? (
                    <VolumeX size={13} />
                  ) : (
                    <Volume2 size={13} />
                  )}
                  <span>{preferences.muted ? 'Sound Off' : 'Sound On'}</span>
                </button>
              </div>

              <Link
                to="/dashboard"
                onClick={onClose}
                className="text-[#76737D] hover:text-[#F5F4F7] transition-colors rivalz-focus"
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
