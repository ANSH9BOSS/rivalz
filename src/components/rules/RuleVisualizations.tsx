import React, { useEffect, useRef } from 'react';
import { Ban, Check, ExternalLink, ShieldCheck, Ticket } from 'lucide-react';
import { BRAND_CONFIG } from '../../config/brand';
import {
  OFFICIAL_APPEAL_CHANNEL,
  type RuleVisualizationKind,
} from '../../data/rules.data';
import { minecraftAssetEngine } from '../../engine/minecraft/MinecraftAssetRegistry';
import { usePerformance } from '../../engine/performance/PerformanceContext';
import { PixelHeartIcon } from '../ranked/chapters/HierarchyChapterHud';
import { Button } from '../ui/Button';
import { ArrowDiagonalIcon, DiscordIcon } from '../ui/Icons';

// ---------------------------------------------------------------------------
// 02. Combat & PvP — 60s Combat Timer, Prohibited Items, TNT Minecart 3.5 Hearts
// ---------------------------------------------------------------------------

const PROHIBITED_COMBAT_ITEMS = [
  { id: 'minecraft:end_crystal', name: 'End Crystal', note: 'Prohibited in PvP' },
  { id: 'minecraft:respawn_anchor', name: 'Respawn Anchor', note: 'Prohibited in PvP' },
  { id: 'minecraft:red_bed', name: 'Bed Bombing', note: 'Prohibited in PvP' },
  { id: 'minecraft:elytra', name: 'Elytra', note: 'Disabled in Combat' },
] as const;

const CombatRulesVisual: React.FC<{ reducedMotion: boolean }> = ({
  reducedMotion,
}) => {
  const timerRef = useRef<HTMLSpanElement>(null);
  const progressRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (reducedMotion) {
      if (timerRef.current) timerRef.current.textContent = '60s';
      if (progressRef.current) progressRef.current.style.transform = 'scaleX(1)';
      return;
    }

    let rafId = 0;
    const cycleMs = 6000;
    const start = performance.now();

    const tick = (now: number) => {
      const elapsed = (now - start) % cycleMs;
      const ratio = 1 - elapsed / cycleMs;
      const displaySec = Math.max(1, Math.ceil(ratio * 60));
      if (timerRef.current) {
        timerRef.current.textContent = `${String(displaySec).padStart(2, '0')}s`;
      }
      if (progressRef.current) {
        progressRef.current.style.transform = `scaleX(${ratio.toFixed(4)})`;
      }
      rafId = requestAnimationFrame(tick);
    };

    rafId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafId);
  }, [reducedMotion]);

  return (
    <div className="mt-8 border-t border-white/[0.10] pt-8 space-y-8">
      {/* Row 1: Combat Timer + TNT Minecart Cap */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-6 border-b border-white/[0.08] pb-8">
        <div className="border border-white/[0.09] bg-[#060609] p-5">
          <div className="flex items-center justify-between gap-3 mb-4">
            <div className="flex items-center gap-2.5">
              <img
                src={minecraftAssetEngine.getSpriteUrl('minecraft:clock')}
                alt="Combat Timer Clock"
                width={16}
                height={16}
                className="pixel-art h-5 w-5 select-none"
              />
              <span className="font-mono-tech text-[11px] uppercase tracking-[0.16em] text-[#A4A0AC]">
                Combat Tag Window
              </span>
            </div>
            <span className="font-mono-tech text-[11px] uppercase tracking-[0.14em] text-[#A855F7]">
              60s Rule
            </span>
          </div>

          <div className="flex items-baseline justify-between gap-4">
            <span
              ref={timerRef}
              className="font-minecraft font-bold text-5xl md:text-6xl leading-none tracking-[-0.01em] text-[#FFFFFF] tabular-nums"
            >
              60s
            </span>
            <p className="rivalz-rules-copy text-xs text-[#A4A0AC] max-w-[26ch] text-right">
              Disconnecting during the 60s combat tag triggers automatic death &amp; item loss.
            </p>
          </div>

          <div className="mt-4 h-[2px] w-full bg-white/[0.08] overflow-hidden">
            <div
              ref={progressRef}
              className="h-full w-full origin-left bg-[#A855F7]"
            />
          </div>
        </div>

        {/* Permitted TNT Minecart 3.5 Hearts */}
        <div className="border border-white/[0.09] bg-[#060609] p-5">
          <div className="flex items-center justify-between gap-3 mb-4">
            <div className="flex items-center gap-2.5">
              <img
                src={minecraftAssetEngine.getSpriteUrl('minecraft:tnt_minecart')}
                alt="TNT Minecart"
                width={16}
                height={16}
                className="pixel-art h-5 w-5 select-none"
              />
              <span className="font-mono-tech text-[11px] uppercase tracking-[0.16em] text-[#F4F2F7]">
                TNT Minecart
              </span>
            </div>
            <span className="inline-flex items-center gap-1 font-mono-tech text-[10px] uppercase tracking-[0.14em] text-[#4ADE80]">
              <Check size={12} />
              Permitted (PvP &amp; Traps)
            </span>
          </div>

          <div className="flex items-center justify-between gap-4 flex-wrap">
            <div className="flex items-center gap-1" aria-label="3.5 Hearts Maximum Damage">
              <PixelHeartIcon state="full" sizeClassName="w-5 h-5" />
              <PixelHeartIcon state="full" sizeClassName="w-5 h-5" />
              <PixelHeartIcon state="full" sizeClassName="w-5 h-5" />
              <PixelHeartIcon state="half" sizeClassName="w-5 h-5" />
            </div>
            <div className="text-right">
              <div className="font-minecraft font-bold text-2xl tracking-[-0.01em] text-[#FFFFFF] tabular-nums">
                3.5 HEARTS MAX
              </div>
              <p className="rivalz-rules-copy text-[11px] text-[#A4A0AC]">
                Capped explosive PvP &amp; trap damage
              </p>
            </div>
          </div>
        </div>
      </div>

      {/* Row 2: Strictly Prohibited Combat Mechanics */}
      <div>
        <div className="flex items-center justify-between mb-3">
          <span className="font-mono-tech text-[11px] uppercase tracking-[0.16em] text-[#A4A0AC]">
            Prohibited in Combat
          </span>
          <span className="font-mono-tech text-[10px] uppercase tracking-[0.14em] text-[#F87171]">
            Zero Tolerance
          </span>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
          {PROHIBITED_COMBAT_ITEMS.map((item) => (
            <div
              key={item.id}
              className="relative border border-white/[0.08] bg-[#050508] p-3.5 flex flex-col justify-between gap-3"
            >
              <div className="flex items-center justify-between">
                <img
                  src={minecraftAssetEngine.getSpriteUrl(item.id)}
                  alt={item.name}
                  width={16}
                  height={16}
                  className="pixel-art h-6 w-6 select-none opacity-85"
                />
                <Ban size={14} className="text-[#EF4444]" aria-hidden="true" />
              </div>
              <div>
                <div className="text-xs font-semibold text-[#F4F2F7]">
                  {item.name}
                </div>
                <div className="font-mono-tech text-[10px] uppercase tracking-[0.12em] text-[#F87171] mt-0.5">
                  {item.note}
                </div>
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
};

// ---------------------------------------------------------------------------
// 06. Player Protection — 200x200 Spawn Zone + 30m Grace (Clean Editorial Metrics)
// ---------------------------------------------------------------------------

const PlayerProtectionVisual: React.FC = () => (
  <div className="mt-8 border-t border-white/[0.10] pt-8">
    <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
      <div className="border border-white/[0.09] bg-[#060609] p-5 flex flex-col justify-between">
        <div className="flex items-center justify-between gap-2 mb-4">
          <div className="flex items-center gap-2.5">
            <img
              src={minecraftAssetEngine.getSpriteUrl('minecraft:shield')}
              alt="Spawn Protection Shield"
              width={16}
              height={16}
              className="pixel-art h-5 w-5 select-none"
            />
            <span className="font-mono-tech text-[11px] uppercase tracking-[0.16em] text-[#A4A0AC]">
              Spawn Zone Perimeter
            </span>
          </div>
          <span className="inline-flex items-center gap-1.5 font-mono-tech text-[10px] uppercase tracking-[0.14em] text-[#4ADE80]">
            <ShieldCheck size={12} />
            Unarmored Protected
          </span>
        </div>

        <div className="font-minecraft font-bold text-4xl md:text-5xl leading-none tracking-[-0.01em] text-[#FFFFFF] tabular-nums">
          200 × 200
        </div>

        <p className="rivalz-rules-copy text-xs leading-relaxed text-[#A4A0AC] mt-3">
          Unarmored players inside the 200 × 200 Spawn perimeter cannot be killed unprovoked unless they attack you or steal your items.
        </p>
      </div>

      <div className="border border-white/[0.09] bg-[#060609] p-5 flex flex-col justify-between">
        <div className="flex items-center justify-between gap-2 mb-4">
          <div className="flex items-center gap-2.5">
            <img
              src={minecraftAssetEngine.getSpriteUrl('minecraft:clock')}
              alt="New-Player Clock"
              width={16}
              height={16}
              className="pixel-art h-5 w-5 select-none"
            />
            <span className="font-mono-tech text-[11px] uppercase tracking-[0.16em] text-[#A4A0AC]">
              New-Player Grace
            </span>
          </div>
          <span className="font-mono-tech text-[10px] uppercase tracking-[0.14em] text-[#A855F7]">
            First Join
          </span>
        </div>

        <div className="font-minecraft font-bold text-4xl md:text-5xl leading-none tracking-[-0.01em] text-[#FFFFFF] tabular-nums">
          30 MIN
        </div>

        <p className="rivalz-rules-copy text-xs leading-relaxed text-[#A4A0AC] mt-3">
          Newly joined players receive 30 minutes of initial grace protection to gather starter gear and exit Spawn safely.
        </p>
      </div>
    </div>
  </div>
);

// ---------------------------------------------------------------------------
// 12. Evidence Requirements — Replay Mod & Flashback Comparison
// ---------------------------------------------------------------------------

const EvidenceComparisonVisual: React.FC = () => (
  <div className="mt-8 border-t border-white/[0.10] pt-8">
    <div className="flex items-center justify-between mb-4">
      <span className="font-mono-tech text-[11px] uppercase tracking-[0.16em] text-[#A4A0AC]">
        Replay Mod &amp; Flashback Admissibility
      </span>
      <img
        src={minecraftAssetEngine.getSpriteUrl('minecraft:enchanted_book')}
        alt="Evidence Ledger"
        width={16}
        height={16}
        className="pixel-art h-5 w-5 select-none"
      />
    </div>

    <div className="grid grid-cols-1 md:grid-cols-2 border border-white/[0.10] divide-y md:divide-y-0 md:divide-x divide-white/[0.10] bg-[#060609]">
      <div className="p-5 space-y-3">
        <div className="flex items-center gap-2 font-mono-tech text-[11px] uppercase tracking-[0.14em] text-[#4ADE80]">
          <Check size={14} />
          <span>Valid Evidence For</span>
        </div>
        <ul className="rivalz-rules-copy space-y-2 text-sm text-[#E4E1EA]">
          <li>• Combat Logging &amp; 60s tag violations</li>
          <li>• Vision Logging (VLOG)</li>
          <li>• Chase Logging &amp; positional evasion</li>
          <li>• World, grief, &amp; Spawn boundary verification</li>
        </ul>
      </div>

      <div className="p-5 space-y-3">
        <div className="flex items-center gap-2 font-mono-tech text-[11px] uppercase tracking-[0.14em] text-[#F87171]">
          <Ban size={14} />
          <span>Not Standalone Proof For</span>
        </div>
        <ul className="rivalz-rules-copy space-y-2 text-sm text-[#D4D0DC]">
          <li>• Hacking &amp; combat cheat accusations</li>
          <li>• Reach, velocity, or killaura hit timing</li>
        </ul>
        <p className="rivalz-rules-copy text-xs text-[#A4A0AC] pt-2 border-t border-white/[0.06]">
          Client-side recording tools can introduce packet/tick delays; hacking accusations require first-person POV video or server verification.
        </p>
      </div>
    </div>
  </div>
);

// ---------------------------------------------------------------------------
// 14. Appeals — Official Discord & Ticket Channel Action
// ---------------------------------------------------------------------------

const AppealsActionPanel: React.FC<{ onOpenDiscordDialog: () => void }> = ({
  onOpenDiscordDialog,
}) => (
  <div className="mt-8 border-t border-white/[0.10] pt-8">
    <div className="border border-white/[0.10] bg-[#060609] p-6 flex flex-col md:flex-row md:items-center justify-between gap-6">
      <div className="space-y-2">
        <div className="flex items-center gap-2 font-mono-tech text-[11px] uppercase tracking-[0.16em] text-[#A855F7]">
          <Ticket size={14} />
          <span>Official Appeals Channel</span>
        </div>
        <div className="font-mono-tech text-lg md:text-xl text-[#FFFFFF] tracking-tight">
          {OFFICIAL_APPEAL_CHANNEL}
        </div>
        <p className="rivalz-rules-copy text-xs leading-relaxed text-[#A4A0AC] max-w-[48ch]">
          Open a ticket in {OFFICIAL_APPEAL_CHANNEL} on the official {BRAND_CONFIG.name} Discord with your IGN, incident date, and supporting evidence.
        </p>
      </div>

      <div className="shrink-0">
        {BRAND_CONFIG.discordInviteUrl ? (
          <Button
            variant="primary"
            href={BRAND_CONFIG.discordInviteUrl}
            external
          >
            <DiscordIcon size={15} />
            <span>Open Ticket</span>
            <ExternalLink size={14} />
          </Button>
        ) : (
          <Button variant="primary" onClick={onOpenDiscordDialog}>
            <DiscordIcon size={15} />
            <span>Open Ticket</span>
            <ArrowDiagonalIcon size={14} />
          </Button>
        )}
      </div>
    </div>
  </div>
);

// ---------------------------------------------------------------------------
// 15. Competitive Kit Rules — Official Reference Link to /kit-rules
// ---------------------------------------------------------------------------

const KitRulesReferencePanel: React.FC = () => (
  <div className="mt-8 border-t border-white/[0.10] pt-8">
    <div className="border border-white/[0.10] bg-[#060609] p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-6">
      <div className="space-y-1.5">
        <div className="flex items-center gap-2.5">
          <img
            src={minecraftAssetEngine.getSpriteUrl('minecraft:mace')}
            alt="Competitive Kit Rules Mace"
            width={16}
            height={16}
            className="pixel-art h-5 w-5 select-none"
          />
          <span className="font-mono-tech text-[11px] uppercase tracking-[0.16em] text-[#A855F7]">
            Competitive Specification
          </span>
        </div>
        <p className="rivalz-rules-copy text-sm text-[#F4F2F7]">
          Mace Policy: {BRAND_CONFIG.macePolicy}
        </p>
      </div>

      <Button variant="outlined" to="/kit-rules">
        <span>View Kit Rules</span>
        <ArrowDiagonalIcon size={14} />
      </Button>
    </div>
  </div>
);

// ---------------------------------------------------------------------------
// Public Dispatcher
// ---------------------------------------------------------------------------

export const RuleVisualizationBlock: React.FC<{
  kind?: RuleVisualizationKind;
  categorySlug: string;
  onOpenDiscordDialog: () => void;
}> = ({ kind, onOpenDiscordDialog }) => {
  const { capabilities } = usePerformance();

  if (!kind) return null;

  switch (kind) {
    case 'combat':
      return <CombatRulesVisual reducedMotion={capabilities.reducedMotion} />;
    case 'protection':
      return <PlayerProtectionVisual />;
    case 'evidence':
      return <EvidenceComparisonVisual />;
    case 'appeals':
      return (
        <AppealsActionPanel onOpenDiscordDialog={onOpenDiscordDialog} />
      );
    case 'kit-rules':
      return <KitRulesReferencePanel />;
    default:
      return null;
  }
};
