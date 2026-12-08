import React, { useEffect, useRef, useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { BRAND_CONFIG } from '../../config/brand';
import { useAudio } from '../../engine/audio/AudioContext';
import { useIntro } from '../../engine/intro/IntroContext';
import { usePerformance } from '../../engine/performance/PerformanceContext';
import { RivalzLogo } from '../brand/RivalzLogo';

interface TopNavProps {
  menuOpen: boolean;
  onOpenMenu: () => void;
  onDiscordClick: () => void;
}

const DESKTOP_LINKS = [
  { path: '/', label: 'Home' },
  { path: '/concepts', label: 'Concepts' },
  { path: '/rules', label: 'Rules' },
  { path: '/apply', label: 'Apply' },
];

export const TopNav: React.FC<TopNavProps> = ({
  menuOpen,
  onOpenMenu,
  onDiscordClick,
}) => {
  const { pathname } = useLocation();
  const { playSfx } = useAudio();
  const { introPhase } = useIntro();
  const { capabilities } = usePerformance();

  const [scrolled, setScrolled] = useState(false);
  const [hidden, setHidden] = useState(false);
  const [focusedWithin, setFocusedWithin] = useState(false);
  const lastScrollY = useRef(0);

  useEffect(() => {
    const onScroll = () => {
      const y = window.scrollY;
      setScrolled(y > 32);

      if (y <= 72) {
        setHidden(false);
      } else if (y - lastScrollY.current > 8) {
        setHidden(true);
      } else if (lastScrollY.current - y > 8) {
        setHidden(false);
      }
      lastScrollY.current = y;
    };

    window.addEventListener('scroll', onScroll, { passive: true });
    onScroll();
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  const isIntroBlocking = pathname === '/' && introPhase === 'active';
  const shouldHide = !menuOpen && !focusedWithin && (isIntroBlocking || hidden);

  return (
    <header
      onFocusCapture={() => setFocusedWithin(true)}
      onBlurCapture={(e) => {
        if (!e.currentTarget.contains(e.relatedTarget as Node | null)) {
          setFocusedWithin(false);
        }
      }}
      className={`fixed top-0 inset-x-0 z-40 h-[72px] transition-all ${
        capabilities.reducedMotion ? 'duration-0' : 'duration-300 ease-out'
      } ${
        shouldHide
          ? '-translate-y-full opacity-0 pointer-events-none'
          : 'translate-y-0 opacity-100'
      } ${
        scrolled
          ? 'bg-[#08070B]/88 backdrop-blur-md border-b border-white/[0.08]'
          : 'bg-transparent border-b border-transparent'
      }`}
    >
      <div className="mx-auto flex h-full max-w-[1360px] items-center justify-between px-5 md:px-10 gap-6">
        {/* Left: Official Rivalz SMP Logo */}
        <Link
          to="/"
          onClick={() => playSfx('click')}
          className="inline-flex items-center py-1 transition-opacity duration-200 hover:opacity-90 rivalz-focus shrink-0"
          data-cursor="navigation"
          aria-label="Rivalz SMP home"
        >
          <RivalzLogo size="nav" />
        </Link>

        {/* Right: Home, Concepts, Rules, Apply, Discord, Menu */}
        <div className="flex items-center gap-6 md:gap-8 shrink-0">
          <nav
            aria-label="Primary navigation"
            className="hidden md:flex items-center gap-7"
          >
            {DESKTOP_LINKS.map((item) => {
              const active =
                item.path === '/'
                  ? pathname === '/'
                  : pathname.startsWith(item.path);
              return (
                <Link
                  key={item.path}
                  to={item.path}
                  onClick={() => playSfx('click')}
                  onMouseEnter={() => playSfx('hover')}
                  data-cursor="textLink"
                  className={`relative py-1.5 text-sm font-medium whitespace-nowrap transition-colors duration-200 rivalz-focus ${
                    active
                      ? 'text-[#F4F2F7]'
                      : 'text-[#A4A0AC] hover:text-[#F4F2F7]'
                  }`}
                >
                  {item.label}
                  <span
                    aria-hidden="true"
                    className={`absolute left-0 right-0 -bottom-0.5 h-[1.5px] transition-transform duration-200 origin-left ${
                      active ? 'scale-x-100' : 'scale-x-0'
                    }`}
                    style={{ backgroundColor: '#8429E8' }}
                  />
                </Link>
              );
            })}

            {BRAND_CONFIG.discordInviteUrl ? (
              <a
                href={BRAND_CONFIG.discordInviteUrl}
                target="_blank"
                rel="noopener noreferrer"
                onClick={() => playSfx('click')}
                data-cursor="textLink"
                className="py-1.5 text-sm font-medium text-[#A4A0AC] hover:text-[#F4F2F7] whitespace-nowrap transition-colors duration-200 rivalz-focus"
              >
                Discord
              </a>
            ) : (
              <button
                type="button"
                onClick={() => {
                  playSfx('click');
                  onDiscordClick();
                }}
                data-cursor="clickable"
                className="py-1.5 text-sm font-medium text-[#A4A0AC] hover:text-[#F4F2F7] whitespace-nowrap transition-colors duration-200 rivalz-focus"
              >
                Discord
              </button>
            )}
          </nav>

          <button
            type="button"
            onClick={() => {
              playSfx('click');
              onOpenMenu();
            }}
            onMouseEnter={() => playSfx('hover')}
            data-cursor="clickable"
            aria-label="Open navigation menu"
            aria-expanded={menuOpen}
            className="inline-flex items-center gap-2.5 py-2 px-1 text-sm font-medium text-[#F4F2F7] hover:text-[#A4A0AC] transition-colors whitespace-nowrap min-h-[40px] rivalz-focus"
          >
            <span className="flex flex-col gap-1 w-4" aria-hidden="true">
              <span className="h-[1.5px] w-full bg-current" />
              <span className="h-[1.5px] w-3 bg-current self-end" />
            </span>
            <span>Menu</span>
          </button>
        </div>
      </div>
    </header>
  );
};
