import React, { useEffect, useRef, useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { useAudio } from '../../engine/audio/AudioContext';
import { useIntro } from '../../engine/intro/IntroContext';
import { usePerformance } from '../../engine/performance/PerformanceContext';
import { navbarAnimationController } from '../../engine/transitions/NavbarAnimationController';
import { useRouteTransition } from '../../engine/transitions/TransitionContext';
import { Search } from 'lucide-react';
import { BRAND_CONFIG } from '../../config/brand';
import { OFFICIAL_RIVALZ_CONFIG } from '../../config/officialConfig';
import { RivalzLogo } from '../brand/RivalzLogo';
import { DiscordIcon } from '../ui/Icons';

interface TopNavProps {
  menuOpen: boolean;
  onOpenMenu: () => void;
  onDiscordClick: () => void;
}

const DESKTOP_LINKS = [
  { path: '/concepts', label: 'Concepts' },
  { path: '/recipes', label: 'Recipes' },
  { path: '/leaderboards', label: 'Leaderboards' },
  { path: '/compare', label: 'Compare' },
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
  const {
    registerNavbarRefs,
    navigateWithTransition,
    prefetchRoute,
    isTransitioning,
  } = useRouteTransition();

  const [scrolled, setScrolled] = useState(false);
  const [hidden, setHidden] = useState(false);
  const [focusedWithin, setFocusedWithin] = useState(false);
  const lastScrollY = useRef(0);
  const prevMenuOpenRef = useRef(menuOpen);

  const headerRef = useRef<HTMLElement>(null);
  const logoTiltRef = useRef<HTMLSpanElement>(null);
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

  // Coordinate navbar retract when FullscreenMenu opens, and reconstruct on close
  useEffect(() => {
    const wasOpen = prevMenuOpenRef.current;
    prevMenuOpenRef.current = menuOpen;
    if (wasOpen === menuOpen) return;

    const refs = {
      header: headerRef.current,
      logoInner: logoInnerRef.current,
      linkInners: linkInnerRefs.current.filter(Boolean) as HTMLElement[],
      activeIndicator: activeIndicatorRef.current,
      menuIconBars: menuBarRefs.current.filter(Boolean) as HTMLElement[],
      menuLabelInner: menuLabelInnerRef.current,
    };

    if (menuOpen) {
      void navbarAnimationController.animateNavbarOut(refs, {
        isMobile: capabilities.isMobileViewport,
        reducedMotion: capabilities.reducedMotion,
      });
    } else if (!isTransitioning) {
      void navbarAnimationController.animateNavbarIn(refs, {
        isMobile: capabilities.isMobileViewport,
        reducedMotion: capabilities.reducedMotion,
      });
    }
  }, [
    menuOpen,
    isTransitioning,
    capabilities.isMobileViewport,
    capabilities.reducedMotion,
  ]);

  useEffect(() => {
    const isPersistentStage =
      pathname === '/' ||
      pathname === '/concepts/corrupted' ||
      pathname === '/recipes';

    const onScroll = () => {
      const y = window.scrollY;
      setScrolled(y > 36);

      if (isPersistentStage || y <= 72 || isTransitioning) {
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
  }, [isTransitioning, pathname]);

  // Subtle pointer-responsive response on the official Rivalz logo (sleeps when idle)
  useEffect(() => {
    if (capabilities.isTouchDevice || capabilities.reducedMotion) return;
    const header = headerRef.current;
    const logoTilt = logoTiltRef.current;
    if (!header || !logoTilt) return;

    let targetX = 0;
    let targetY = 0;
    let curX = 0;
    let curY = 0;
    let rafId = 0;
    let prevMs = performance.now();

    const stepTilt = (now: number) => {
      const dt = Math.min(0.06, Math.max(0.001, (now - prevMs) / 1000));
      prevMs = now;
      const alpha = 1 - Math.exp(-12 * dt);
      curX += (targetX - curX) * alpha;
      curY += (targetY - curY) * alpha;

      if (logoTiltRef.current) {
        const settled =
          Math.abs(targetX - curX) < 0.002 &&
          Math.abs(targetY - curY) < 0.002 &&
          targetX === 0 &&
          targetY === 0;
        if (settled) {
          curX = 0;
          curY = 0;
          logoTiltRef.current.style.transform = 'none';
          rafId = 0;
          return;
        }
        logoTiltRef.current.style.transform = `perspective(500px) translate3d(${(curX * 3.2).toFixed(2)}px, ${(curY * 2.2).toFixed(2)}px, 0) rotateY(${(curX * 3.5).toFixed(2)}deg) rotateX(${(-curY * 3.0).toFixed(2)}deg)`;
      }

      if (
        Math.abs(targetX - curX) > 0.002 ||
        Math.abs(targetY - curY) > 0.002
      ) {
        rafId = requestAnimationFrame(stepTilt);
      } else {
        rafId = 0;
      }
    };

    const wakeTilt = () => {
      if (!rafId) {
        prevMs = performance.now();
        rafId = requestAnimationFrame(stepTilt);
      }
    };

    const onMove = (e: PointerEvent) => {
      const rect = header.getBoundingClientRect();
      const nx = ((e.clientX - rect.left) / Math.max(1, rect.width)) * 2 - 1;
      const ny = ((e.clientY - rect.top) / Math.max(1, rect.height)) * 2 - 1;
      targetX = Math.max(-1, Math.min(1, nx));
      targetY = Math.max(-1, Math.min(1, ny));
      wakeTilt();
    };

    const onLeave = () => {
      targetX = 0;
      targetY = 0;
      wakeTilt();
    };

    header.addEventListener('pointermove', onMove, { passive: true });
    header.addEventListener('pointerleave', onLeave);

    return () => {
      if (rafId) cancelAnimationFrame(rafId);
      header.removeEventListener('pointermove', onMove);
      header.removeEventListener('pointerleave', onLeave);
    };
  }, [capabilities.isTouchDevice, capabilities.reducedMotion]);

  const handleNavClick = (
    e: React.MouseEvent<HTMLAnchorElement>,
    targetPath: string,
    sharedLogoId?: 'home',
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
    const sharedRect =
      sharedLogoId && logoInnerRef.current
        ? logoInnerRef.current.getBoundingClientRect()
        : null;
    navigateWithTransition(targetPath, {
      sharedLogoId,
      sharedElementRect: sharedRect,
    });
  };

  const isIntroBlocking = pathname === '/' && introPhase === 'active';
  const shouldHide =
    menuOpen || (!focusedWithin && !isTransitioning && (isIntroBlocking || hidden));

  return (
    <header
      ref={headerRef}
      onFocusCapture={() => setFocusedWithin(true)}
      onBlurCapture={(e) => {
        if (!e.currentTarget.contains(e.relatedTarget as Node | null)) {
          setFocusedWithin(false);
        }
      }}
      className={`fixed top-0 inset-x-0 z-40 h-[calc(56px+var(--safe-top))] sm:h-[calc(68px+var(--safe-top))] pt-[var(--safe-top)] transition-[transform,opacity,background-color,border-color] ${
        capabilities.reducedMotion ? 'duration-0' : 'duration-300 ease-out'
      } ${
        shouldHide
          ? '-translate-y-full opacity-0 pointer-events-none'
          : 'translate-y-0 opacity-100'
      } ${
        scrolled
          ? 'bg-[#07060A]/84 backdrop-blur-md border-b border-white/[0.06]'
          : 'bg-gradient-to-b from-[#07060A]/70 to-transparent border-b border-transparent'
      }`}
    >
      <div className="mx-auto flex h-full max-w-[1360px] items-center justify-between px-[max(1rem,var(--safe-left))] pr-[max(1rem,var(--safe-right))] md:px-10 gap-8">
        {/* Left: Official Rivalz SMP Logo with subtle pointer response */}
        <Link
          to="/"
          onClick={(e) => handleNavClick(e, '/', 'home')}
          onMouseEnter={() => prefetchRoute('/')}
          onFocus={() => prefetchRoute('/')}
          className="inline-flex items-center py-1 overflow-hidden transition-opacity duration-200 hover:opacity-95 rivalz-focus shrink-0"
          data-cursor="logo-interaction"
          data-cursor-label="Home"
          aria-label="Rivalz SMP home"
        >
          <span
            ref={logoTiltRef}
            className="inline-flex items-center will-change-transform"
          >
            <span
              ref={logoInnerRef}
              data-shared-logo="home"
              className="inline-flex items-center will-change-transform"
            >
              <RivalzLogo size="nav" />
            </span>
          </span>
        </Link>

        {/* Center: Clean single-line navigation links */}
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
                onMouseEnter={() => {
                  playSfx('hover');
                  prefetchRoute(item.path);
                }}
                onFocus={() => prefetchRoute(item.path)}
                data-cursor="navigation"
                data-cursor-label={item.label}
                className={`group relative py-1.5 text-[13px] font-medium tracking-[0.01em] whitespace-nowrap shrink-0 transition-colors duration-150 rivalz-focus ${
                  active
                    ? 'text-[#FFFFFF]'
                    : 'text-[#A4A0AC] hover:text-[#FFFFFF]'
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
                  className={`absolute left-0 right-0 -bottom-0.5 h-[1.5px] transition-transform duration-300 ease-[cubic-bezier(0.16,1,0.3,1)] origin-left ${
                    active ? 'scale-x-100' : 'scale-x-0 group-hover:scale-x-75'
                  }`}
                  style={{ backgroundColor: '#9D4EDD' }}
                />
              </Link>
            );
          })}
        </nav>

        {/* Right: Search, Discord & Spatial Menu */}
        <div className="flex items-center gap-2 sm:gap-3 shrink-0">
          <button
            type="button"
            onClick={() => {
              playSfx('click');
              window.dispatchEvent(new CustomEvent('rivalz:open-search'));
            }}
            onMouseEnter={() => playSfx('hover')}
            data-cursor="navigation"
            data-cursor-label="Search"
            aria-label="Search players and teams"
            className="inline-flex items-center justify-center gap-1.5 py-2 px-2.5 text-[13px] font-medium text-[#A4A0AC] hover:text-[#FFFFFF] transition-colors whitespace-nowrap shrink-0 min-h-[44px] min-w-[44px] rivalz-focus"
          >
            <Search size={14} />
            <span className="hidden sm:inline">Search</span>
          </button>

          <a
            href={BRAND_CONFIG.discordInviteUrl || OFFICIAL_RIVALZ_CONFIG.discord.inviteUrl}
            target="_blank"
            rel="noopener noreferrer"
            onClick={() => playSfx('click')}
            onMouseEnter={() => playSfx('hover')}
            data-cursor="navigation"
            data-cursor-label="Discord"
            aria-label="Join Rivalz Discord"
            className="inline-flex items-center justify-center gap-1.5 py-2 px-2.5 text-[13px] font-medium text-[#A4A0AC] hover:text-[#FFFFFF] transition-colors whitespace-nowrap shrink-0 min-h-[44px] min-w-[44px] rivalz-focus"
          >
            <DiscordIcon size={15} className="text-[#A855F7]" />
            <span className="hidden sm:inline">Discord</span>
          </a>

          <span className="h-3.5 w-px bg-white/[0.10]" aria-hidden="true" />

          <button
            type="button"
            onClick={() => {
              playSfx('click');
              onOpenMenu();
            }}
            onMouseEnter={() => playSfx('hover')}
            data-cursor="navigation"
            data-cursor-label="Menu"
            aria-label="Open navigation menu"
            aria-expanded={menuOpen}
            className="inline-flex items-center justify-center gap-2.5 py-2 pl-2 pr-1 text-[13px] font-medium text-[#F5F3F8] hover:text-[#C084FC] transition-colors whitespace-nowrap shrink-0 min-h-[44px] min-w-[44px] rivalz-focus"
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
                className="h-[1.5px] w-2.5 bg-current self-end will-change-transform"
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
