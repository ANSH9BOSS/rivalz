import React, { useCallback, useEffect, useRef, useState } from 'react';
import gsap from 'gsap';
import { ArrowLeft, Check, Copy, MessageSquare } from 'lucide-react';
import { BRAND_CONFIG } from '../config/brand';
import { useCopyServerIp } from '../hooks/useCopyServerIp';
import { useAudio } from '../engine/audio/AudioContext';
import { usePerformance } from '../engine/performance/PerformanceContext';
import {
  CORRUPTED_PRIMARY_NAV,
  CorruptedNavRail,
} from '../components/corrupted/shared/CorruptedNavRail';
import { OriginSection } from '../components/corrupted/OriginSection';
import { CorruptionExhibition } from '../components/corrupted/corruptions/CorruptionExhibition';
import { WattEngineSection } from '../components/corrupted/WattEngineSection';
import { MythicalWeaponsExhibition } from '../components/corrupted/weapons/MythicalWeaponsExhibition';
import { CraftingGridSection } from '../components/corrupted/CraftingGridSection';
import { FieldManualSection } from '../components/corrupted/FieldManualSection';
import { DiscordInviteDialog } from '../components/navigation/DiscordInviteDialog';
import { Button } from '../components/ui/Button';
import { ArrowDiagonalIcon } from '../components/ui/Icons';

export const CorruptedExperiencePage: React.FC = () => {
  const { capabilities } = usePerformance();
  const { playSfx } = useAudio();
  const { copied, copyIp } = useCopyServerIp();
  const [discordOpen, setDiscordOpen] = useState(false);
  const [activeSectionId, setActiveSectionId] = useState<string>(
    CORRUPTED_PRIMARY_NAV[0].id,
  );

  const transitionOverlayRef = useRef<HTMLDivElement>(null);
  const transitionBeamRef = useRef<HTMLDivElement>(null);
  const sectionTlRef = useRef<gsap.core.Timeline | null>(null);

  const jumpToSection = useCallback(
    (sectionId: string) => {
      const target = document.getElementById(sectionId);
      if (!target) return;

      if (capabilities.reducedMotion) {
        target.scrollIntoView({ behavior: 'auto', block: 'start' });
        setActiveSectionId(sectionId);
        return;
      }

      const overlay = transitionOverlayRef.current;
      const beam = transitionBeamRef.current;
      if (!overlay || !beam) {
        target.scrollIntoView({ behavior: 'smooth', block: 'start' });
        return;
      }

      sectionTlRef.current?.kill();
      playSfx('transition');

      const tl = gsap.timeline({
        onComplete: () => {
          sectionTlRef.current = null;
        },
      });
      sectionTlRef.current = tl;

      tl.set(overlay, { pointerEvents: 'auto' })
        .fromTo(
          overlay,
          { opacity: 0 },
          { opacity: 0.72, duration: 0.14, ease: 'power2.in' },
        )
        .fromTo(
          beam,
          { scaleX: 0.15, opacity: 0.2 },
          { scaleX: 1, opacity: 0.9, duration: 0.16, ease: 'power3.out' },
          0,
        )
        .call(() => {
          target.scrollIntoView({ behavior: 'auto', block: 'start' });
          setActiveSectionId(sectionId);
        })
        .to(overlay, { opacity: 0, duration: 0.22, ease: 'power2.out' })
        .to(beam, { scaleX: 0, opacity: 0, duration: 0.18, ease: 'power2.in' }, '<')
        .set(overlay, { pointerEvents: 'none' });
    },
    [capabilities.reducedMotion, playSfx],
  );

  useEffect(() => {
    const sections = CORRUPTED_PRIMARY_NAV.map((c) =>
      document.getElementById(c.id),
    ).filter(Boolean) as HTMLElement[];

    if (sections.length === 0) return;

    const io = new IntersectionObserver(
      (entries) => {
        const visible = entries
          .filter((e) => e.isIntersecting)
          .sort((a, b) => b.intersectionRatio - a.intersectionRatio);
        if (visible[0]?.target?.id) {
          setActiveSectionId(visible[0].target.id);
        }
      },
      {
        rootMargin: '-20% 0px -45% 0px',
        threshold: [0.1, 0.35, 0.65],
      },
    );

    sections.forEach((el) => io.observe(el));
    return () => {
      io.disconnect();
      sectionTlRef.current?.kill();
    };
  }, []);

  return (
    <div data-concept="corrupted" className="relative bg-[#050507] text-[#F0EDF5]">
      <CorruptedNavRail
        activeSectionId={activeSectionId}
        onSelectSection={jumpToSection}
      />

      <div
        ref={transitionOverlayRef}
        aria-hidden="true"
        className="pointer-events-none fixed inset-0 z-[55] flex items-center justify-center bg-[#050507] opacity-0"
      >
        <div
          ref={transitionBeamRef}
          className="h-[1px] w-[min(44vw,320px)] bg-gradient-to-r from-transparent via-[#873CFF] to-transparent opacity-0"
        />
      </div>

      {/* 1. Compact Cinematic Introduction */}
      <OriginSection onSelectSection={jumpToSection} />

      {/* 2 & 3. Interactive 9-Corruption Selector Strip + Shared Verified Info Panel */}
      <CorruptionExhibition />

      {/* 4. Compact Watt Containment Reactor */}
      <WattEngineSection />

      {/* 5. Mythical Arsenal 3D Continuous Stage */}
      <MythicalWeaponsExhibition />

      {/* 6. Interactive Crafting & Rebirth Combined Section */}
      <CraftingGridSection />

      {/* 7. Compact Player Command Guide */}
      <FieldManualSection />

      {/* 8. Discord & play.rivalzsmp.fun Connection CTA Bridge */}
      <section
        aria-label="Connect to RivalzSmp"
        className="border-t border-white/[0.08] bg-[#08070D]"
      >
        <div className="mx-auto max-w-[1440px] px-5 py-10 md:px-10 flex flex-col lg:flex-row lg:items-center justify-between gap-6">
          <div className="flex flex-wrap items-center gap-3">
            <button
              type="button"
              onClick={copyIp}
              className="inline-flex items-center gap-2.5 px-4 py-2.5 bg-[#050507] border border-white/[0.14] hover:border-[#873CFF] text-xs font-mono-tech text-[#F0EDF5] transition-colors rivalz-focus"
            >
              <span>{BRAND_CONFIG.serverAddress}</span>
              {copied ? (
                <Check size={13} className="text-[#22C55E]" />
              ) : (
                <Copy size={13} className="text-[#9A96A3]" />
              )}
            </button>

            {BRAND_CONFIG.discordInviteUrl ? (
              <a
                href={BRAND_CONFIG.discordInviteUrl}
                target="_blank"
                rel="noopener noreferrer"
                onClick={() => playSfx('click')}
                className="inline-flex items-center gap-2 px-4 py-2.5 bg-[#873CFF] text-[#F0EDF5] text-xs font-mono-tech uppercase tracking-[0.12em] hover:bg-[#9652FF] transition-colors rivalz-focus"
              >
                <MessageSquare size={14} />
                <span>Join Discord</span>
              </a>
            ) : (
              <button
                type="button"
                onClick={() => {
                  playSfx('click');
                  setDiscordOpen(true);
                }}
                className="inline-flex items-center gap-2 px-4 py-2.5 bg-[#873CFF] text-[#F0EDF5] text-xs font-mono-tech uppercase tracking-[0.12em] hover:bg-[#9652FF] transition-colors rivalz-focus"
              >
                <MessageSquare size={14} />
                <span>Join Discord</span>
              </button>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-6">
            <Button variant="textLink" to="/concepts">
              <ArrowLeft size={14} />
              <span>All SMP Concepts</span>
            </Button>
            <Button variant="textLink" to="/concepts/ranked">
              <span>Ranked SMP</span>
              <ArrowDiagonalIcon size={13} />
            </Button>
            <Button variant="textLink" to="/concepts/weapons">
              <span>Weapons SMP</span>
              <ArrowDiagonalIcon size={13} />
            </Button>
          </div>
        </div>
      </section>

      <DiscordInviteDialog
        open={discordOpen}
        onClose={() => setDiscordOpen(false)}
      />
    </div>
  );
};
