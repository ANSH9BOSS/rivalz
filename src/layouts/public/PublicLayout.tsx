import React, { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import Lenis from 'lenis';
import { BRAND_CONFIG } from '../../config/brand';
import { useCinematicDirector } from '../../engine/director/CinematicDirectorContext';
import { usePerformance } from '../../engine/performance/PerformanceContext';
import { useRouteTransition } from '../../engine/transitions/TransitionContext';
import { BackgroundEngine } from '../../components/ui/BackgroundEngine';
import { RivalzLogo } from '../../components/brand/RivalzLogo';
import { DiscordInviteDialog } from '../../components/navigation/DiscordInviteDialog';
import { FullscreenMenu } from '../../components/navigation/FullscreenMenu';
import { GlobalSearchModal } from '../../components/navigation/GlobalSearchModal';
import { TopNav } from '../../components/navigation/TopNav';
import { useCopyServerIp } from '../../hooks/useCopyServerIp';

interface PublicLayoutProps {
  children: React.ReactNode;
  conceptAttribute?: string;
  accentHex?: string;
}

const FOOTER_LINKS = [
  { path: '/concepts', label: 'Concepts' },
  { path: '/leaderboards', label: 'Leaderboards' },
  { path: '/compare', label: 'Compare' },
  { path: '/activity', label: 'Activity' },
  { path: '/hall-of-fame', label: 'Hall of Fame' },
  { path: '/status', label: 'Status' },
  { path: '/rules', label: 'Rules' },
  { path: '/apply', label: 'Apply' },
  { path: '/kit-rules', label: 'Kit Rules' },
  { path: '/recipes', label: 'Recipes' },
  { path: '/support', label: 'Support' },
];

export const PublicLayout: React.FC<PublicLayoutProps> = ({
  children,
  conceptAttribute,
  accentHex,
}) => {
  const { capabilities } = usePerformance();
  const { navigateWithTransition, prefetchRoute } = useRouteTransition();
  const { menuOpen, setMenuOpen } = useCinematicDirector();
  const [discordDialogOpen, setDiscordDialogOpen] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const lenisRef = useRef<Lenis | null>(null);
  const { copied, copyIp } = useCopyServerIp();

  useEffect(() => {
    const onOpenSearch = () => setSearchOpen(true);
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setSearchOpen((prev) => !prev);
      }
    };
    window.addEventListener('rivalz:open-search', onOpenSearch);
    window.addEventListener('keydown', onKeyDown);
    return () => {
      window.removeEventListener('rivalz:open-search', onOpenSearch);
      window.removeEventListener('keydown', onKeyDown);
    };
  }, []);

  useEffect(() => {
    // Keep native iOS/Android momentum scroll intact on touch/mobile viewports
    if (
      capabilities.reducedMotion ||
      capabilities.isTouchDevice ||
      capabilities.isMobileViewport ||
      menuOpen
    ) {
      if (lenisRef.current) {
        lenisRef.current.destroy();
        lenisRef.current = null;
      }
      return;
    }

    const lenis = new Lenis({
      duration: 1.05,
      easing: (t) => Math.min(1, 1.001 - Math.pow(2, -10 * t)),
      smoothWheel: true,
    });
    lenisRef.current = lenis;

    let rafId = 0;
    const raf = (time: number) => {
      lenis.raf(time);
      rafId = requestAnimationFrame(raf);
    };
    rafId = requestAnimationFrame(raf);

    return () => {
      cancelAnimationFrame(rafId);
      lenis.destroy();
      lenisRef.current = null;
    };
  }, [
    capabilities.reducedMotion,
    capabilities.isTouchDevice,
    capabilities.isMobileViewport,
    menuOpen,
  ]);

  const handleLinkClick = (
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
    navigateWithTransition(targetPath);
  };

  return (
    <div
      data-concept={conceptAttribute}
      className="relative min-h-screen flex flex-col overflow-x-clip bg-[#08070B] text-[#F4F2F7]"
    >
      <BackgroundEngine accentHex={accentHex} showHalftone={false} />

      <TopNav
        menuOpen={menuOpen}
        onOpenMenu={() => setMenuOpen(true)}
        onDiscordClick={() => setDiscordDialogOpen(true)}
      />

      <FullscreenMenu
        open={menuOpen}
        onClose={() => setMenuOpen(false)}
        onDiscordClick={() => setDiscordDialogOpen(true)}
      />

      <DiscordInviteDialog
        open={discordDialogOpen}
        onClose={() => setDiscordDialogOpen(false)}
      />

      <GlobalSearchModal
        open={searchOpen}
        onClose={() => setSearchOpen(false)}
      />

      <main id="main-content" className="relative z-10 flex-1 outline-none">
        {children}
      </main>

      <footer className="relative z-10 border-t border-white/[0.08] bg-[#08070B] pb-[var(--safe-bottom)]">
        <div className="mx-auto max-w-[1360px] px-5 py-12 md:px-10 md:py-16">
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-8 pb-10 border-b border-white/[0.08]">
            <div className="space-y-2.5">
              <RivalzLogo size="sm" />
              <p className="text-xs text-[#A4A0AC]">
                {BRAND_CONFIG.tagline} · {BRAND_CONFIG.serverType}
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-6">
              <button
                type="button"
                onClick={() => void copyIp()}
                data-cursor="copy"
                data-cursor-label="Copy IP"
                className={`font-mono-tech text-xs border-b py-2 min-h-[44px] inline-flex items-center transition-colors rivalz-focus ${
                  copied
                    ? 'text-[#A855F7] border-[#A855F7]'
                    : 'text-[#A4A0AC] hover:text-[#F4F2F7] border-white/15 hover:border-[#8429E8]'
                }`}
              >
                {copied ? 'Copied: ' : ''}
                {BRAND_CONFIG.serverAddress}
              </button>
            </div>
          </div>

          <div className="mt-8 flex flex-wrap items-center justify-between gap-4 text-xs text-[#726E7C]">
            <nav
              aria-label="Footer navigation"
              className="flex flex-wrap items-center gap-x-6 gap-y-1"
            >
              {FOOTER_LINKS.map((item) => (
                <Link
                  key={item.path}
                  to={item.path}
                  onMouseEnter={() => prefetchRoute(item.path)}
                  onClick={(e) => handleLinkClick(e, item.path)}
                  className="inline-flex min-h-[40px] items-center hover:text-[#F4F2F7] transition-colors whitespace-nowrap rivalz-focus"
                >
                  {item.label}
                </Link>
              ))}
            </nav>
            <p className="text-xs">
              {BRAND_CONFIG.name} · {BRAND_CONFIG.developer}
            </p>
          </div>
        </div>
      </footer>
    </div>
  );
};
