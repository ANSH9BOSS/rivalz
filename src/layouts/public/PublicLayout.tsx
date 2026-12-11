import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { BRAND_CONFIG } from '../../config/brand';
import { OFFICIAL_RIVALZ_CONFIG } from '../../config/officialConfig';
import { useCinematicDirector } from '../../engine/director/CinematicDirectorContext';
import { usePerformance } from '../../engine/performance/PerformanceContext';
import { useRouteTransition } from '../../engine/transitions/TransitionContext';
import { BackgroundEngine } from '../../components/ui/BackgroundEngine';
import { RivalzLogo } from '../../components/brand/RivalzLogo';
import { DiscordInviteDialog } from '../../components/navigation/DiscordInviteDialog';
import { FullscreenMenu } from '../../components/navigation/FullscreenMenu';
import { GlobalSearchModal } from '../../components/navigation/GlobalSearchModal';
import { TopNav } from '../../components/navigation/TopNav';
import { DiscordIcon } from '../../components/ui/Icons';
import { useCopyServerIp } from '../../hooks/useCopyServerIp';

interface PublicLayoutProps {
  children: React.ReactNode;
  conceptAttribute?: string;
  accentHex?: string;
}

const FOOTER_LINKS = [
  { path: '/concepts', label: 'Concepts' },
  { path: '/leaderboards', label: 'Leaderboards' },
  { path: '/events', label: 'Events' },
  { path: '/community', label: 'Community' },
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
  const { navigateWithTransition, prefetchRoute } = useRouteTransition();
  const { menuOpen, setMenuOpen } = useCinematicDirector();
  const [discordDialogOpen, setDiscordDialogOpen] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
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

  // Native browser scrolling is preserved globally across desktop and mobile without wheel hijacking.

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
      className="relative min-h-screen flex flex-col overflow-x-clip bg-[#07060A] text-[#F5F3F8]"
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

      <footer className="relative z-10 border-t border-white/[0.06] bg-[#07060A] pb-[var(--safe-bottom)]">
        <div className="mx-auto max-w-[1360px] px-5 py-12 md:px-10 md:py-14">
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-6 pb-8 border-b border-white/[0.06]">
            <div className="flex flex-wrap items-center gap-4">
              <RivalzLogo size="sm" />
              <span className="hidden sm:inline-block h-4 w-px bg-white/[0.10]" aria-hidden="true" />
              <p className="text-xs text-[#8E8A98]">
                {BRAND_CONFIG.tagline} · {BRAND_CONFIG.serverType}
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-3">
              <a
                href={BRAND_CONFIG.discordInviteUrl || OFFICIAL_RIVALZ_CONFIG.discord.inviteUrl}
                target="_blank"
                rel="noopener noreferrer"
                data-cursor="navigation"
                data-cursor-label="Discord"
                aria-label="Join Rivalz SMP Discord"
                className="font-mono-tech text-xs px-3.5 py-2 border min-h-[40px] inline-flex items-center gap-2 text-[#C4C0CE] hover:text-[#FFFFFF] border-white/[0.10] hover:border-[#8429E8]/60 bg-[#0C0A11] transition-colors rivalz-focus"
              >
                <DiscordIcon size={15} className="text-[#A855F7]" />
                <span>Discord</span>
              </a>

              <button
                type="button"
                onClick={() => void copyIp()}
                data-cursor="copy"
                data-cursor-label="Copy IP"
                className={`font-mono-tech text-xs px-3.5 py-2 border min-h-[40px] inline-flex items-center transition-colors rivalz-focus ${
                  copied
                    ? 'text-[#C084FC] border-[#A855F7]/50 bg-[#8429E8]/10'
                    : 'text-[#C4C0CE] hover:text-[#FFFFFF] border-white/[0.10] hover:border-white/[0.25] bg-[#0C0A11]'
                }`}
              >
                {copied ? 'Copied: ' : ''}
                {BRAND_CONFIG.serverAddress}
              </button>
            </div>
          </div>

          <div className="mt-6 flex flex-col lg:flex-row lg:items-center justify-between gap-4 text-xs text-[#726E7C]">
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
                  className="inline-flex min-h-[36px] items-center hover:text-[#F5F3F8] transition-colors whitespace-nowrap rivalz-focus"
                >
                  {item.label}
                </Link>
              ))}
            </nav>
            <p className="text-xs shrink-0 text-[#726E7C]">
              {BRAND_CONFIG.name} · {BRAND_CONFIG.developer}
            </p>
          </div>
        </div>
      </footer>
    </div>
  );
};
