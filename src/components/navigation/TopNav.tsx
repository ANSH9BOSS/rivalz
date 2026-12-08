import React, { useEffect, useRef, useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { BRAND_CONFIG } from '../../config/brand';
import { useAudio } from '../../engine/audio/AudioContext';
import { useIntro } from '../../engine/intro/IntroContext';
import { usePerformance } from '../../engine/performance/PerformanceContext';
import { useRouteTransition } from '../../engine/transitions/TransitionContext';
import { RivalzLogo } from '../brand/RivalzLogo';

interface TopNavProps {
  menuOpen: boolean;
  onOpenMenu: () => void;
  onDiscordClick: () => void;
}

const DESKTOP_LINKS = [
  { path: '/concepts', label: 'Concepts' },
  { path: '/rules', label: 'Rules' },
];

export const TopNav: React.FC<TopNavProps> = ({
  menuOpen,
  onOpenMenu,
}) => {
  const { pathname } = useLocation();
  const { playSfx } = useAudio();
  const { introPhase } = useIntro();
  const { capabilities } = usePerformance();
  const { registerNavbarRefs, navigateWithTransition, isTransitioning } =
    useRouteTransition();

  const [scrolled, setScrolled] = useState(false);
  const [hidden, setHidden] = useState(false);
  const [focusedWithin, setFocusedWithin] = useState(false);
  const lastScrollY = useRef(0);

  const headerRef = useRef<HTMLElement>(null);
  const logoInnerRef = useRef<HTMLSpanElement>(null);
  const linkInnerRefs = useRef<Array<HTMLSpanElement | null>>([]);
  const activeIndicatorRef = useRef<HTMLSpanElement>(null);
  const menuBarRefs = useRef<Array<HTMLSpanElement | null>>([]);
  const menuLabelInnerRef = useRef<HTMLSpanElement>(null);

  useEffect(() => {
    const linkInners = linkInnerRefs.current.filter(Boolean) as HTMLElement[];

    registerNavbarRefs({
      header: headerRef.current,
      logoInner: logoInnerRef.current,
      linkInners,
      activeIndicator: activeIndicatorRef.current,
      menuIconBars: menuBarRefs.current.filter(Boolean) as HTMLElement[],
      menuLabelInner: menuLabelInnerRef.current,
    });

    return () => {
      registerNavbarRefs(null);
    };
  }, [pathname, registerNavbarRefs]);

  useEffect(() => {
    const onScroll = () => {
      const y = window.scrollY;
      setScrolled(y > 36);

      if (y <= 72 || isTransitioning) {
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
  }, [isTransitioning]);

  const handleNavClick = (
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
    playSfx('click');
    navigateWithTransition(targetPath);
  };

  const isIntroBlocking = pathname === '/' && introPhase === 'active';
  const shouldHide =
    !menuOpen && !focusedWithin && !isTransitioning && (isIntroBlocking || hidden);

  return (
    <header
      ref={headerRef}
      onFocusCapture={() => setFocusedWithin(true)}
      onBlurCapture={(e) => {
        if (!e.currentTarget.contains(e.relatedTarget as Node | null)) {
          setFocusedWithin(false);
        }
      }}
      className={`fixed top-0 inset-x-0 z-40 h-[72px] transition-[transform,opacity,background-color,border-color] ${
        capabilities.reducedMotion ? 'duration-0' : 'duration-300 ease-out'
      } ${
        shouldHide
          ? '-translate-y-full opacity-0 pointer-events-none'
          : 'translate-y-0 opacity-100'
      } ${
        scrolled
          ? 'bg-[#08070B]/92 border-b border-white/[0.08]'
          : 'bg-gradient-to-b from-[#08070B]/75 via-[#08070B]/28 to-transparent border-b border-transparent'
      }`}
    >
      <div className="mx-auto flex h-full max-w-[1360px] items-center justify-between px-5 md:px-10 gap-6">
        {/* Left: Official Rivalz SMP Logo */}
        <Link
          to="/"
          onClick={(e) => handleNavClick(e, '/')}
          className="inline-flex items-center py-1 overflow-hidden transition-opacity duration-200 hover:opacity-90 rivalz-focus shrink-0"
          data-cursor="navigation"
          aria-label="Rivalz SMP home"
        >
          <span
            ref={logoInnerRef}
            className="inline-flex items-center will-change-transform"
          >
            <RivalzLogo size="nav" />
          </span>
        </Link>

        {/* Right: Concepts, Rules, Menu */}
        <div className="flex items-center gap-7 md:gap-9 shrink-0">
          <nav
            aria-label="Primary navigation"
            className="hidden md:flex items-center gap-8"
          >
            {DESKTOP_LINKS.map((item, idx) => {
              const active = pathname.startsWith(item.path);
              return (
                <Link
                  key={item.path}
                  to={item.path}
                  onClick={(e) => handleNavClick(e, item.path)}
                  onMouseEnter={() => playSfx('hover')}
                  data-cursor="textLink"
                  className={`relative py-1.5 text-sm font-medium whitespace-nowrap transition-colors duration-200 rivalz-focus ${
                    active
                      ? 'text-[#FFFFFF]'
                      : 'text-[#E8E6F0]/85 hover:text-[#FFFFFF]'
                  }`}
                >
                  <span className="inline-flex overflow-hidden">
                    <span
                      ref={(el) => {
                        linkInnerRefs.current[idx] = el;
                      }}
                      className="inline-block will-change-transform"
                    >
                      {item.label}
                    </span>
                  </span>
                  <span
                    ref={active ? activeIndicatorRef : undefined}
                    aria-hidden="true"
                    className={`absolute left-0 right-0 -bottom-0.5 h-[1.5px] transition-transform duration-200 origin-left ${
                      active ? 'scale-x-100' : 'scale-x-0'
                    }`}
                    style={{ backgroundColor: '#8429E8' }}
                  />
                </Link>
              );
            })}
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
            className="inline-flex items-center gap-2.5 py-2 px-1 text-sm font-medium text-[#FFFFFF] hover:text-[#A4A0AC] transition-colors whitespace-nowrap min-h-[40px] rivalz-focus"
          >
            <span className="flex flex-col gap-1 w-4" aria-hidden="true">
              <span
                ref={(el) => {
                  menuBarRefs.current[0] = el;
                }}
                className="h-[1.5px] w-full bg-current will-change-transform"
              />
              <span
                ref={(el) => {
                  menuBarRefs.current[1] = el;
                }}
                className="h-[1.5px] w-3 bg-current self-end will-change-transform"
              />
            </span>
            <span className="inline-flex overflow-hidden">
              <span
                ref={menuLabelInnerRef}
                className="inline-block will-change-transform"
              >
                Menu
              </span>
            </span>
          </button>
        </div>
      </div>
    </header>
  );
};
