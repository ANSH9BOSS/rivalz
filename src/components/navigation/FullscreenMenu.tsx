import React, { useEffect, useRef, useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { AnimatePresence, motion } from 'motion/react';
import { Check, Copy, Monitor, Volume2, VolumeX, X } from 'lucide-react';
import { BRAND_CONFIG } from '../../config/brand';
import { CONCEPT_LOGO_ASSETS } from '../../data/corruptionRegistry';
import { MOTION_PERSONALITIES } from '../../design-system/motion/motionConfig';
import { useAudio } from '../../engine/audio/AudioContext';
import { minecraftAssetEngine } from '../../engine/minecraft/MinecraftAssetRegistry';
import { usePerformance } from '../../engine/performance/PerformanceContext';
import { useRouteTransition } from '../../engine/transitions/TransitionContext';
import { useCopyServerIp } from '../../hooks/useCopyServerIp';
import type { ConceptId, QualityLevel } from '../../types/brand';
import { ConceptMark } from '../brand/ConceptMark';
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
  { id: 'ultra', label: 'Ultra' },
  { id: 'high', label: 'High' },
  { id: 'balanced', label: 'Balanced' },
  { id: 'low', label: 'Performance' },
];

type SpatialMenuItem = {
  id:
    | 'home'
    | 'corrupted'
    | 'ranked'
    | 'weapons'
    | 'leaderboards'
    | 'recipes'
    | 'rules'
    | 'discord';
  path: string | null;
  label: string;
  subtitle: string;
  accentHex: string;
  secondaryHex: string;
  conceptId?: ConceptId;
  minecraftSpriteId?: string;
  external?: boolean;
};

const SPATIAL_MENU_ENTRIES: SpatialMenuItem[] = [
  {
    id: 'home',
    path: '/',
    label: 'Home',
    subtitle: 'Three Realms · Unified Experience',
    accentHex: '#8429E8',
    secondaryHex: '#2E105E',
  },
  {
    id: 'corrupted',
    path: '/concepts/corrupted',
    label: 'Corrupted SMP',
    subtitle: CONCEPT_LOGO_ASSETS.corrupted.subtitle,
    accentHex: CONCEPT_LOGO_ASSETS.corrupted.palette.accent,
    secondaryHex: CONCEPT_LOGO_ASSETS.corrupted.palette.secondary,
    conceptId: 'corrupted',
    minecraftSpriteId: 'rivalz:corruption/ender',
  },
  {
    id: 'ranked',
    path: '/concepts/ranked',
    label: 'Ranked SMP',
    subtitle: CONCEPT_LOGO_ASSETS.ranked.subtitle,
    accentHex: CONCEPT_LOGO_ASSETS.ranked.palette.accent,
    secondaryHex: CONCEPT_LOGO_ASSETS.ranked.palette.secondary,
    conceptId: 'ranked',
    minecraftSpriteId: 'minecraft:diamond_chestplate',
  },
  {
    id: 'weapons',
    path: '/concepts/weapons',
    label: 'Weapons SMP',
    subtitle: CONCEPT_LOGO_ASSETS.weapons.subtitle,
    accentHex: CONCEPT_LOGO_ASSETS.weapons.palette.accent,
    secondaryHex: CONCEPT_LOGO_ASSETS.weapons.palette.secondary,
    conceptId: 'weapons',
    minecraftSpriteId: 'minecraft:mace',
  },
  {
    id: 'leaderboards',
    path: '/leaderboards',
    label: 'Leaderboards',
    subtitle: 'Rivalz Dominion · Competitive Standings',
    accentHex: '#A855F7',
    secondaryHex: '#2E105E',
    minecraftSpriteId: 'minecraft:end_crystal',
  },
  {
    id: 'recipes',
    path: '/recipes',
    label: 'Recipes',
    subtitle: '17 Custom 3D Crafting Schematics',
    accentHex: '#8429E8',
    secondaryHex: '#35105E',
  },
  {
    id: 'rules',
    path: '/rules',
    label: 'Rules',
    subtitle: 'Semi-private governance',
    accentHex: '#A855F7',
    secondaryHex: '#35105E',
    minecraftSpriteId: 'minecraft:enchanted_book',
  },
  {
    id: 'discord',
    path: null,
    label: 'Discord',
    subtitle: 'Community announcements & player portal',
    accentHex: '#8429E8',
    secondaryHex: '#35105E',
    external: true,
  },
];

const SECONDARY_LINKS = [
  { path: '/players', label: 'Players' },
  { path: '/teams', label: 'Teams' },
  { path: '/hall-of-fame', label: 'Hall of Fame' },
  { path: '/compare', label: 'Compare' },
  { path: '/activity', label: 'Live Activity' },
  { path: '/status', label: 'Server Status' },
  { path: '/apply', label: 'Apply' },
  { path: '/kit-rules', label: 'Kit Rules' },
  { path: '/support', label: 'Support' },
];

function resolveInitialMenuIndex(pathname: string): number {
  const idx = SPATIAL_MENU_ENTRIES.findIndex((e) =>
    e.path ? (e.path === '/' ? pathname === '/' : pathname.startsWith(e.path)) : false,
  );
  return idx >= 0 ? idx : 1; // Default highlight Corrupted SMP if visiting secondary page
}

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
  const { navigateWithTransition, prefetchRoute } = useRouteTransition();
  const { serverAddress, copied, copyIp } = useCopyServerIp();

  const [hoveredIndex, setHoveredIndex] = useState<number>(() =>
    resolveInitialMenuIndex(pathname),
  );
  const [pointer, setPointer] = useState({ x: 0, y: 0 });
  const closeBtnRef = useRef<HTMLButtonElement>(null);
  const previewMarkRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    setHoveredIndex(resolveInitialMenuIndex(pathname));
    playSfx('menu-open');
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const focusTimer = window.setTimeout(() => {
      closeBtnRef.current?.focus();
    }, 80);

    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        playSfx('menu-close');
        onClose();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => {
      window.clearTimeout(focusTimer);
      document.body.style.overflow = prevOverflow;
      window.removeEventListener('keydown', onKey);
    };
  }, [open, pathname, onClose, playSfx]);

  const handleCloseClick = () => {
    playSfx('menu-close');
    onClose();
  };

  const handleMenuNavigate = (
    e: React.MouseEvent<HTMLAnchorElement>,
    targetPath: string,
    sharedLogoId?: ConceptId | 'home',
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
    const sharedRect =
      sharedLogoId && previewMarkRef.current
        ? previewMarkRef.current.getBoundingClientRect()
        : null;
    navigateWithTransition(targetPath, {
      fromMenu: true,
      closeMenu: onClose,
      sharedLogoId,
      sharedElementRect: sharedRect,
    });
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (capabilities.isTouchDevice || capabilities.reducedMotion) return;
    const nx = (e.clientX / Math.max(1, window.innerWidth)) * 2 - 1;
    const ny = (e.clientY / Math.max(1, window.innerHeight)) * 2 - 1;
    setPointer({
      x: Math.max(-1, Math.min(1, nx)),
      y: Math.max(-1, Math.min(1, ny)),
    });
  };

  const activeEntry = SPATIAL_MENU_ENTRIES[hoveredIndex] || SPATIAL_MENU_ENTRIES[0];
  const spec = MOTION_PERSONALITIES.luxury;
  const reduced = capabilities.reducedMotion;

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          key="fullscreen-menu"
          role="dialog"
          aria-modal="true"
          aria-label="Rivalz SMP spatial navigation"
          onPointerMove={handlePointerMove}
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
            duration: reduced ? 0.01 : 0.42,
            ease: spec.ease,
          }}
          className="fixed inset-0 z-[80] overflow-y-auto bg-[#060509] text-[#F4F2F7]"
        >
          {/* Ambient dynamic environment lighting shifting smoothly per hovered item */}
          <div
            aria-hidden="true"
            className="pointer-events-none fixed inset-0 transition-all duration-500 ease-out"
            style={{
              backgroundImage: `radial-gradient(ellipse 56% 52% at ${72 + pointer.x * 4}% ${46 + pointer.y * 4}%, ${activeEntry.accentHex}22 0%, ${activeEntry.secondaryHex}14 38%, transparent 74%)`,
            }}
          />

          {/* Subtle grain layer */}
          <div
            aria-hidden="true"
            className="pointer-events-none fixed inset-0 rivalz-grain opacity-50"
          />

          {/* Top accent hairline */}
          <motion.div
            aria-hidden="true"
            initial={{ scaleX: 0 }}
            animate={{ scaleX: 1 }}
            exit={{ scaleX: 0 }}
            transition={{ duration: reduced ? 0.01 : 0.48, ease: spec.ease }}
            className="relative z-10 h-[1.5px] w-full origin-center transition-colors duration-500"
            style={{
              background: `linear-gradient(90deg, transparent 5%, ${activeEntry.accentHex} 50%, transparent 95%)`,
            }}
          />

          <div className="relative z-10 mx-auto flex min-h-[calc(100%-2px)] max-w-[1360px] flex-col justify-between px-5 pt-[calc(1.25rem+var(--safe-top))] pb-[calc(1.5rem+var(--safe-bottom))] md:px-10 md:py-8">
            {/* Top Bar inside Spatial Menu */}
            <div className="flex items-center justify-between pb-5 border-b border-white/[0.08]">
              <Link
                to="/"
                onClick={(e) => handleMenuNavigate(e, '/', 'home')}
                onMouseEnter={() => prefetchRoute('/')}
                data-cursor="navigation"
                data-cursor-label="Home"
                className="rivalz-focus transition-opacity duration-200 hover:opacity-90"
              >
                <RivalzLogo size="nav" />
              </Link>

              <button
                ref={closeBtnRef}
                type="button"
                onClick={handleCloseClick}
                data-cursor="close"
                data-cursor-label="Close"
                aria-label="Close navigation menu"
                className="inline-flex items-center gap-2 px-3.5 py-2 text-sm font-medium text-[#F4F2F7] border border-white/15 hover:border-[#8429E8] transition-colors min-h-[44px] rivalz-focus"
              >
                <X size={15} />
                <span>Close</span>
              </button>
            </div>

            {/* Main Spatial Split: Editorial Navigation (Left) + Materializing Concept Stage (Right) */}
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-12 py-8 md:py-10 items-center">
              <nav
                aria-label="Primary spatial directory"
                className="lg:col-span-7 flex flex-col"
              >
                {SPATIAL_MENU_ENTRIES.map((entry, idx) => {
                  const active = entry.path
                    ? entry.path === '/'
                      ? pathname === '/'
                      : pathname.startsWith(entry.path)
                    : false;
                  const isHovered = hoveredIndex === idx;
                  const sharedId = entry.conceptId ?? (entry.id === 'home' ? 'home' : undefined);

                  const rowContent = (
                    <div
                      className="flex items-baseline justify-between gap-4 py-3.5 border-b border-white/[0.08] transition-colors"
                      style={{
                        borderBottomColor: isHovered
                          ? `${entry.accentHex}70`
                          : undefined,
                      }}
                    >
                      <div className="flex items-baseline gap-5 min-w-0">
                        <span className="font-mono-tech text-xs text-[#726E7C] tabular-nums shrink-0">
                          {String(idx + 1).padStart(2, '0')}
                        </span>
                        <span className="inline-block overflow-hidden pr-6">
                          <span
                            className="inline-block font-display text-3xl sm:text-4xl md:text-[44px] leading-[1.08] font-bold tracking-[-0.025em] transition-all duration-300 ease-[cubic-bezier(0.16,1,0.3,1)] will-change-transform"
                            style={{
                              color:
                                isHovered || active
                                  ? entry.accentHex
                                  : '#F4F2F7',
                              transform: isHovered
                                ? !reduced
                                  ? `perspective(900px) translate3d(8px, 0, 0) rotateY(${(pointer.x * 2.5).toFixed(2)}deg)`
                                  : 'translate3d(8px, 0, 0)'
                                : undefined,
                            }}
                          >
                            {entry.label}
                          </span>
                        </span>
                      </div>

                      <div className="flex items-center gap-3 shrink-0">
                        {isHovered && entry.conceptId && (
                          <span
                            className="hidden sm:inline font-mono-tech text-[10px] uppercase tracking-[0.16em]"
                            style={{ color: entry.accentHex }}
                          >
                            Explore
                          </span>
                        )}
                        <span
                          className={`inline-flex transition-transform duration-200 ${
                            isHovered
                              ? 'translate-x-0.5 -translate-y-0.5'
                              : 'text-[#726E7C]'
                          }`}
                          style={{
                            color: isHovered ? entry.accentHex : undefined,
                          }}
                        >
                          <ArrowDiagonalIcon size={16} />
                        </span>
                      </div>
                    </div>
                  );

                  return (
                    <motion.div
                      key={entry.id}
                      initial={
                        reduced
                          ? false
                          : { opacity: 0, clipPath: 'inset(0 0 100% 0)', y: 12 }
                      }
                      animate={{
                        opacity: 1,
                        clipPath: 'inset(0 0 0% 0)',
                        y: 0,
                      }}
                      transition={{
                        duration: reduced ? 0.01 : 0.42,
                        delay: reduced ? 0 : 0.08 + idx * 0.04,
                        ease: spec.ease,
                      }}
                    >
                      {entry.external ? (
                        BRAND_CONFIG.discordInviteUrl ? (
                          <a
                            href={BRAND_CONFIG.discordInviteUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            onMouseEnter={() => {
                              setHoveredIndex(idx);
                              playSfx('hover');
                            }}
                            onFocus={() => setHoveredIndex(idx)}
                            onClick={() => playSfx('click')}
                            data-cursor="navigation"
                            data-cursor-label="Discord"
                            className="block rivalz-focus"
                          >
                            {rowContent}
                          </a>
                        ) : (
                          <button
                            type="button"
                            onMouseEnter={() => {
                              setHoveredIndex(idx);
                              playSfx('hover');
                            }}
                            onFocus={() => setHoveredIndex(idx)}
                            onClick={() => {
                              playSfx('click');
                              onClose();
                              onDiscordClick();
                            }}
                            data-cursor="navigation"
                            data-cursor-label="Discord"
                            className="w-full text-left rivalz-focus"
                          >
                            {rowContent}
                          </button>
                        )
                      ) : (
                        <Link
                          to={entry.path!}
                          onMouseEnter={() => {
                            setHoveredIndex(idx);
                            playSfx('hover');
                            if (entry.path) prefetchRoute(entry.path);
                          }}
                          onFocus={() => {
                            setHoveredIndex(idx);
                            if (entry.path) prefetchRoute(entry.path);
                          }}
                          onClick={(e) =>
                            handleMenuNavigate(e, entry.path!, sharedId)
                          }
                          data-cursor={entry.conceptId ? 'explore' : 'navigation'}
                          data-cursor-label={entry.label}
                          className="block rivalz-focus"
                        >
                          {rowContent}
                        </Link>
                      )}
                    </motion.div>
                  );
                })}
              </nav>

              {/* Right: Restrained Interactive Spatial Concept Preview (No cards, no castle backgrounds) */}
              <div className="hidden lg:flex lg:col-span-5 flex-col justify-between min-h-[380px] pl-10 border-l border-white/[0.08]">
                <div className="relative flex-1 flex flex-col items-center justify-center py-6">
                  {/* Subtle orbital atmospheric ring responding to pointer */}
                  <div
                    aria-hidden="true"
                    className="pointer-events-none absolute w-64 h-64 rounded-full border transition-all duration-500 ease-out"
                    style={{
                      borderColor: `${activeEntry.accentHex}30`,
                      transform: !reduced
                        ? `translate3d(${(pointer.x * -10).toFixed(1)}px, ${(pointer.y * -8).toFixed(1)}px, 0) scale(${activeEntry.conceptId ? 1.06 : 0.96})`
                        : undefined,
                    }}
                  />
                  <div
                    aria-hidden="true"
                    className="pointer-events-none absolute w-48 h-48 rounded-full border border-dashed transition-all duration-700 ease-out"
                    style={{
                      borderColor: `${activeEntry.accentHex}22`,
                      transform: !reduced
                        ? `translate3d(${(pointer.x * 6).toFixed(1)}px, ${(pointer.y * 6).toFixed(1)}px, 0) rotate(${hoveredIndex * 28}deg)`
                        : undefined,
                    }}
                  />

                  {/* Official Logo / Identity Materialization */}
                  <div
                    ref={previewMarkRef}
                    data-shared-logo={
                      activeEntry.conceptId ??
                      (activeEntry.id === 'home' ? 'home' : undefined)
                    }
                    className="relative z-10 flex items-center justify-center transition-transform duration-500 ease-[cubic-bezier(0.16,1,0.3,1)] will-change-transform"
                    style={{
                      transform: !reduced
                        ? `perspective(900px) translate3d(${(pointer.x * 10).toFixed(1)}px, ${(pointer.y * 8).toFixed(1)}px, 0) rotateY(${(pointer.x * 6).toFixed(2)}deg) rotateX(${(-pointer.y * 5).toFixed(2)}deg)`
                        : undefined,
                    }}
                  >
                    <AnimatePresence mode="wait">
                      <motion.div
                        key={activeEntry.id}
                        initial={
                          reduced
                            ? { opacity: 0 }
                            : { opacity: 0, scale: 0.9, y: 8 }
                        }
                        animate={{ opacity: 1, scale: 1, y: 0 }}
                        exit={
                          reduced
                            ? { opacity: 0 }
                            : { opacity: 0, scale: 0.94, y: -6 }
                        }
                        transition={{ duration: reduced ? 0.01 : 0.24, ease: spec.ease }}
                        className="flex flex-col items-center gap-4"
                      >
                        {activeEntry.id === 'home' && <RivalzLogo size="lg" />}

                        {activeEntry.conceptId && (
                          <ConceptMark
                            id={activeEntry.conceptId}
                            sizeClassName="w-32 h-32"
                          />
                        )}

                        {activeEntry.id === 'leaderboards' && (
                          <img
                            src={minecraftAssetEngine.getSpriteUrl('minecraft:end_crystal')}
                            alt="Rivalz Dominion"
                            width={64}
                            height={64}
                            className="pixel-art w-20 h-20 select-none"
                            style={{
                              filter:
                                'drop-shadow(0 0 18px rgba(168, 85, 247, 0.48))',
                            }}
                          />
                        )}

                        {activeEntry.id === 'recipes' && (
                          <img
                            src="/assets/minecraft/textures/block/crafting_table_top.png"
                            alt="Custom Recipes"
                            width={64}
                            height={64}
                            className="pixel-art w-20 h-20 select-none border border-[#8429E8]/50"
                            style={{
                              filter:
                                'drop-shadow(0 0 18px rgba(132, 41, 232, 0.45))',
                            }}
                          />
                        )}

                        {activeEntry.id === 'rules' && (
                          <img
                            src={minecraftAssetEngine.getSpriteUrl(
                              'minecraft:enchanted_book',
                            )}
                            alt="Server Rules"
                            width={64}
                            height={64}
                            className="pixel-art w-20 h-20 select-none"
                            style={{
                              filter:
                                'drop-shadow(0 0 18px rgba(168, 85, 247, 0.45))',
                            }}
                          />
                        )}

                        {activeEntry.id === 'discord' && (
                          <div className="flex h-24 w-24 items-center justify-center border border-[#8429E8]/45 bg-[#0C0A14]/60">
                            <span className="font-display text-2xl font-bold tracking-tight text-[#F4F2F7]">
                              R/DC
                            </span>
                          </div>
                        )}
                      </motion.div>
                    </AnimatePresence>
                  </div>

                  {/* Preview caption below materialized logo */}
                  <div className="relative z-10 mt-6 text-center space-y-1.5 max-w-[34ch]">
                    <div className="inline-flex items-center justify-center gap-2">
                      {activeEntry.minecraftSpriteId && (
                        <img
                          src={minecraftAssetEngine.getSpriteUrl(
                            activeEntry.minecraftSpriteId,
                          )}
                          alt=""
                          width={16}
                          height={16}
                          className="pixel-art w-4 h-4 select-none opacity-85"
                        />
                      )}
                      <span
                        className="font-mono-tech text-[11px] uppercase tracking-[0.18em]"
                        style={{ color: activeEntry.accentHex }}
                      >
                        {activeEntry.label}
                      </span>
                    </div>
                    <p className="text-xs text-[#A4A0AC] leading-relaxed">
                      {activeEntry.subtitle}
                    </p>
                  </div>
                </div>

                {/* Compact Preferences & Server IP */}
                <div className="space-y-3 pt-5 border-t border-white/[0.08]">
                  <div className="flex items-center justify-between gap-4">
                    <span className="font-mono-tech text-xs text-[#A4A0AC]">
                      {serverAddress}
                    </span>
                    <button
                      type="button"
                      onClick={() => void copyIp()}
                      data-cursor="copy"
                      data-cursor-label="Copy IP"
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

                  <div className="flex items-center justify-between gap-4">
                    <button
                      type="button"
                      onClick={toggleMute}
                      data-cursor="button-hover"
                      data-cursor-label={preferences.muted ? 'Audio On' : 'Mute'}
                      className="inline-flex items-center gap-2 text-xs font-medium text-[#A4A0AC] hover:text-[#F4F2F7] transition-colors rivalz-focus"
                    >
                      {preferences.muted ? (
                        <VolumeX size={14} />
                      ) : (
                        <Volume2 size={14} className="text-[#8429E8]" />
                      )}
                      <span>
                        {preferences.muted ? 'Audio Off' : 'Audio On'}
                      </span>
                    </button>

                    <div
                      role="group"
                      aria-label="Graphics quality preset"
                      className="flex items-center gap-1.5"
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
                            aria-pressed={selected}
                            className={`px-2 py-0.5 text-[10px] font-mono-tech uppercase tracking-[0.06em] border transition-colors rivalz-focus ${
                              selected
                                ? 'border-[#8429E8] text-[#FFFFFF] bg-[#8429E8]/15'
                                : 'border-white/[0.1] text-[#8E8B98] hover:text-[#F4F2F7]'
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

            {/* Quiet Bottom Utility Strip (Desktop secondary pages & Mobile controls) */}
            <div className="flex flex-wrap items-center justify-between gap-4 pt-5 border-t border-white/[0.08] text-xs">
              <div className="flex flex-wrap items-center gap-x-5 gap-y-1">
                {SECONDARY_LINKS.map((sec) => (
                  <Link
                    key={sec.path}
                    to={sec.path}
                    onMouseEnter={() => prefetchRoute(sec.path)}
                    onClick={(e) => handleMenuNavigate(e, sec.path)}
                    className="inline-flex min-h-[40px] items-center text-[#8E8B98] hover:text-[#F4F2F7] transition-colors rivalz-focus"
                  >
                    {sec.label}
                  </Link>
                ))}

                <button
                  type="button"
                  onClick={toggleMute}
                  className="lg:hidden inline-flex min-h-[44px] items-center gap-1.5 text-[#A4A0AC] hover:text-[#F4F2F7]"
                >
                  {preferences.muted ? (
                    <VolumeX size={13} />
                  ) : (
                    <Volume2 size={13} />
                  )}
                  <span>{preferences.muted ? 'Audio Off' : 'Audio On'}</span>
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
                  className="lg:hidden inline-flex min-h-[44px] items-center gap-1.5 text-[#A4A0AC] hover:text-[#F4F2F7]"
                >
                  <Monitor size={13} />
                  <span>{qualityLevel}</span>
                </button>
              </div>

              <span className="font-mono-tech text-[11px] text-[#726E7C]">
                {BRAND_CONFIG.serverAddress}
              </span>
            </div>
          </div>
        </motion.div>
      )}
    </AnimatePresence>
  );
};
