import React, { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import Lenis from 'lenis';
import { BRAND_CONFIG } from '../../config/brand';
import { ExperimentalCursor } from '../../engine/cursor/ExperimentalCursor';
import { usePerformance } from '../../engine/performance/PerformanceContext';
import { BackgroundEngine } from '../../components/ui/BackgroundEngine';
import { RivalzLogo } from '../../components/brand/RivalzLogo';
import { DiscordInviteDialog } from '../../components/navigation/DiscordInviteDialog';
import { FullscreenMenu } from '../../components/navigation/FullscreenMenu';
import { TopNav } from '../../components/navigation/TopNav';
import { useCopyServerIp } from '../../hooks/useCopyServerIp';

interface PublicLayoutProps {
  children: React.ReactNode;
  conceptAttribute?: string;
  accentHex?: string;
}

const FOOTER_LINKS = [
  { path: '/concepts', label: 'Concepts' },
  { path: '/rules', label: 'Rules' },
  { path: '/apply', label: 'Apply' },
  { path: '/kit-rules', label: 'Kit Rules' },
  { path: '/recipes', label: 'Recipes' },
  { path: '/status', label: 'Status' },
  { path: '/support', label: 'Support' },
];

export const PublicLayout: React.FC<PublicLayoutProps> = ({
  children,
  conceptAttribute,
  accentHex,
}) => {
  const { capabilities } = usePerformance();
  const [menuOpen, setMenuOpen] = useState(false);
  const [discordDialogOpen, setDiscordDialogOpen] = useState(false);
  const lenisRef = useRef<Lenis | null>(null);
  const { copied, copyIp } = useCopyServerIp();

  useEffect(() => {
    if (capabilities.reducedMotion || menuOpen) {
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
  }, [capabilities.reducedMotion, menuOpen]);

  return (
    <div
      data-concept={conceptAttribute}
      className="relative min-h-screen flex flex-col bg-[#08080B] text-[#F5F4F7]"
    >
      <BackgroundEngine accentHex={accentHex} showHalftone={false} />
      <ExperimentalCursor />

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

      <main id="main-content" className="relative z-10 flex-1">
        {children}
      </main>

      <footer className="relative z-10 border-t border-white/[0.08] bg-[#08080B]">
        <div className="mx-auto max-w-[1360px] px-5 py-12 md:px-10 md:py-16">
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-8 pb-10 border-b border-white/[0.08]">
            <div className="space-y-2.5">
              <RivalzLogo size="sm" />
              <p className="text-xs text-[#A3A0AA]">
                {BRAND_CONFIG.tagline} · {BRAND_CONFIG.serverType}
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-6">
              <button
                type="button"
                onClick={() => void copyIp()}
                data-cursor="copy"
                className="font-mono-tech text-xs text-[#A3A0AA] hover:text-[#F5F4F7] border-b border-white/15 hover:border-[#8B32E8] py-1 transition-colors rivalz-focus"
              >
                {copied ? 'Copied: ' : ''}
                {BRAND_CONFIG.serverAddress}
              </button>
              <Link
                to="/dashboard"
                className="text-xs text-[#76737D] hover:text-[#F5F4F7] py-1 transition-colors rivalz-focus"
              >
                Staff Dashboard
              </Link>
            </div>
          </div>

          <div className="mt-8 flex flex-wrap items-center justify-between gap-4 text-xs text-[#76737D]">
            <nav
              aria-label="Footer navigation"
              className="flex flex-wrap items-center gap-x-7 gap-y-2"
            >
              {FOOTER_LINKS.map((item) => (
                <Link
                  key={item.path}
                  to={item.path}
                  className="hover:text-[#F5F4F7] transition-colors whitespace-nowrap rivalz-focus"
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
