import React, { useEffect, useRef, useState } from 'react';
import { ChevronLeft, ChevronRight, Sparkles, X } from 'lucide-react';
import {
  calculateExtendedPotionDuration,
  calculateMultipliedXp,
  formatRankStat,
  RANK_REVEAL_TIMING,
  type RankTierSpec,
} from '../../../data/rankedSmpRegistry';
import type { AbilityAudioCue } from '../../../engine/abilities/AbilitySimulationEngine';
import { useAudio } from '../../../engine/audio/AudioContext';
import { minecraftAssetEngine } from '../../../engine/minecraft/MinecraftAssetRegistry';
import { MaskedSlideText } from '../../corrupted/corruptions/MaskedSlideText';

interface HierarchyChapterHudProps {
  tiers: RankTierSpec[];
  selectedIndex: number;
  navDirection: 1 | -1;
  reducedMotion?: boolean;
  diamondRef: React.RefObject<HTMLDivElement | null>;
  onSelectIndex: (index: number) => void;
  onStepCarousel: (delta: number) => void;
  onRevealStateChange: (running: boolean, frame: number) => void;
  onEmitAudio: (cue: AbilityAudioCue) => void;
}

type DetailPanelKind = 'health' | 'xp' | 'potion' | 'storage' | 'roulette' | null;

export const PixelHeartIcon: React.FC<{
  state: 'full' | 'half' | 'empty';
  sizeClassName?: string;
}> = ({ state, sizeClassName = 'w-3.5 h-3.5' }) => (
  <svg
    viewBox="0 0 9 9"
    className={`${sizeClassName} pixel-art shrink-0 transition-transform duration-200 ${
      state === 'full' ? 'scale-100' : 'scale-95'
    }`}
    shapeRendering="crispEdges"
    aria-hidden="true"
  >
    <path
      d="M1 1h2v1h1v1h1V2h1V1h2v1h1v3H8v1H7v1H6v1H5v1H4V8H3V7H2V6H1V5H0V2h1V1z"
      fill="#0D0E12"
    />
    <path
      d="M1 2h2v1h1v1h1V3h1V2h2v3H7v1H6v1H5v1H4V7H3V6H2V5H1V2z"
      fill="#262028"
    />
    {(state === 'full' || state === 'half') && (
      <>
        <path d="M1 2h2v1h1v1h1v4H4V7H3V6H2V5H1V2z" fill="#DC2626" />
        <rect x="2" y="2" width="1" height="1" fill="#FCA5A5" />
      </>
    )}
    {state === 'full' && (
      <path d="M5 3h1V2h2v3H7v1H6v1H5V3z" fill="#B91C1C" />
    )}
  </svg>
);

const PixelXpOrbIcon: React.FC<{ pulseKey: number }> = ({ pulseKey }) => (
  <svg
    key={pulseKey}
    viewBox="0 0 8 8"
    className="w-4 h-4 pixel-art shrink-0 transition-transform duration-150"
    shapeRendering="crispEdges"
    aria-hidden="true"
  >
    <rect x="2" y="1" width="4" height="6" fill="#4ADE80" />
    <rect x="1" y="2" width="6" height="4" fill="#22C55E" />
    <rect x="2" y="2" width="2" height="2" fill="#FEF08A" />
    <rect x="4" y="4" width="2" height="2" fill="#15803D" />
  </svg>
);

export const HierarchyChapterHud: React.FC<HierarchyChapterHudProps> = ({
  tiers,
  selectedIndex,
  navDirection,
  reducedMotion = false,
  diamondRef,
  onSelectIndex,
  onStepCarousel,
  onRevealStateChange,
  onEmitAudio,
}) => {
  const { playSfx } = useAudio();
  const selected = tiers[selectedIndex] ?? tiers[0];

  const [detailPanel, setDetailPanel] = useState<DetailPanelKind>(null);
  const [baseXp, setBaseXp] = useState(25);
  const [collectedXp, setCollectedXp] = useState(0);
  const [xpOrbPulse, setXpOrbPulse] = useState(0);
  const [basePotionSec, setBasePotionSec] = useState(180);
  const [excludedPotion, setExcludedPotion] = useState(false);
  const [deathDropPreview, setDeathDropPreview] = useState(false);

  // Integrated 4.0s Season Rank Reveal (40 frames, 2 ticks/frame = 80 ticks)
  const [revealRunning, setRevealRunning] = useState(false);
  const [revealFrame, setRevealFrame] = useState(0);
  const [revealBanner, setRevealBanner] = useState<string | null>(null);
  const revealTimerRef = useRef<number | null>(null);

  // Integrated Roulette (20 spins, winner last 3 spins)
  const [rouletteSpin, setRouletteSpin] = useState(0);
  const [rouletteRunning, setRouletteRunning] = useState(false);
  const [roulettePlayer, setRoulettePlayer] = useState<string>(
    RANK_REVEAL_TIMING.roulette.demoParticipants[0],
  );
  const rouletteTimerRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (revealTimerRef.current) window.clearTimeout(revealTimerRef.current);
      if (rouletteTimerRef.current) window.clearTimeout(rouletteTimerRef.current);
    };
  }, []);

  const stopReveal = () => {
    if (revealTimerRef.current) window.clearTimeout(revealTimerRef.current);
    setRevealRunning(false);
    onRevealStateChange(false, 0);
  };

  const triggerRankReveal = () => {
    if (revealRunning) {
      stopReveal();
      return;
    }
    if (revealTimerRef.current) window.clearTimeout(revealTimerRef.current);

    const numbered = tiers.filter((t) => t.rank >= 1);
    const chosen = numbered[Math.floor(Math.random() * numbered.length)] ?? tiers[0];
    const targetIdx = tiers.findIndex((t) => t.rank === chosen.rank);

    setRevealRunning(true);
    setRevealBanner(null);
    setRevealFrame(0);
    onRevealStateChange(true, 0);

    const totalFrames = RANK_REVEAL_TIMING.seasonStart.totalFrames; // 40
    const msPerFrame = RANK_REVEAL_TIMING.seasonStart.ticksPerFrame * 50; // 100ms

    const advance = (frame: number) => {
      const pitch =
        RANK_REVEAL_TIMING.seasonStart.basePitch +
        frame * RANK_REVEAL_TIMING.seasonStart.pitchStepPerFrame;
      onEmitAudio({
        sound: 'NOTE_BLOCK_HAT',
        volume: 0.7,
        pitch,
        tick: frame * 2,
      });

      setRevealFrame(frame);
      onRevealStateChange(true, frame);

      if (frame < totalFrames - 1) {
        if (frame % 2 === 0 && numbered.length > 0) {
          const previewIdx = (targetIdx + (totalFrames - frame) * 3) % numbered.length;
          onSelectIndex(previewIdx);
        }
        revealTimerRef.current = window.setTimeout(() => advance(frame + 1), msPerFrame);
      } else {
        onSelectIndex(Math.max(0, targetIdx));
        onEmitAudio({ sound: 'PLAYER_LEVELUP', volume: 0.85, pitch: 1.0, tick: 80 });
        onEmitAudio({
          sound: 'TOAST_CHALLENGE_COMPLETE',
          volume: 0.8,
          pitch: 1.0,
          tick: 80,
        });
        setRevealRunning(false);
        onRevealStateChange(false, totalFrames);
        setRevealBanner(chosen.label);
      }
    };

    advance(0);
  };

  const triggerRoulette = () => {
    if (rouletteRunning) return;
    if (rouletteTimerRef.current) window.clearTimeout(rouletteTimerRef.current);

    const players = RANK_REVEAL_TIMING.roulette.demoParticipants;
    const winner = players[Math.floor(Math.random() * players.length)];
    setRouletteRunning(true);
    setRouletteSpin(0);

    const stepSpin = (spin: number) => {
      const current =
        spin >= RANK_REVEAL_TIMING.roulette.winnerStartSpin
          ? winner
          : players[spin % players.length];
      setRouletteSpin(spin);
      setRoulettePlayer(current);
      onEmitAudio({
        sound: 'NOTE_BLOCK_HAT',
        volume: 0.6,
        pitch: 0.9 + (spin / RANK_REVEAL_TIMING.roulette.totalSpins) * 0.4,
        tick: spin,
      });

      if (spin < RANK_REVEAL_TIMING.roulette.totalSpins) {
        const delayMs = RANK_REVEAL_TIMING.roulette.getDelayTicks(spin) * 50;
        rouletteTimerRef.current = window.setTimeout(() => stepSpin(spin + 1), delayMs);
      } else {
        onEmitAudio({
          sound: 'TOAST_CHALLENGE_COMPLETE',
          volume: 0.75,
          pitch: 1.05,
          tick: 20,
        });
        setRouletteRunning(false);
      }
    };

    stepSpin(1);
  };

  const xpResult = calculateMultipliedXp(baseXp, selected.xpMultiplier);
  const potionResultSec = calculateExtendedPotionDuration(
    basePotionSec,
    selected.potionMultiplier,
    excludedPotion,
  );

  const heartCount = selected.hearts ?? 0;
  const heartSlots = Array.from({ length: 20 }).map((_, idx) => {
    const n = idx + 1;
    if (heartCount >= n) return 'full';
    if (heartCount >= n - 0.5) return 'half';
    return 'empty';
  });

  const unlockedSlots = selected.extraInventorySlots ?? 0;

  return (
    <>
      {/* TOP-LEFT FLOATING RANK IDENTITY & NUMERICAL STATS (ZERO AI COPY) */}
      <div className="pointer-events-none absolute top-[98px] lg:top-[82px] left-4 sm:left-6 lg:left-40 right-4 z-30 flex flex-col sm:flex-row sm:items-start justify-between gap-4">
        <div className="pointer-events-auto max-w-md space-y-2">
          <div className="flex items-center gap-2 font-mono-tech text-[10px] uppercase tracking-[0.22em] text-[#8D95A5]">
            <span>02 · Hierarchy</span>
            <span>·</span>
            <span style={{ color: selected.gradient.from }}>
              {selected.gradient.bandLabel}
            </span>
          </div>

          <MaskedSlideText
            textKey={selected.key}
            direction={navDirection}
            reducedMotion={reducedMotion}
          >
            <div className="flex items-baseline gap-3">
              <h1
                className="font-display text-3xl sm:text-5xl font-bold tracking-tight bg-clip-text text-transparent leading-none"
                style={{
                  backgroundImage: `linear-gradient(95deg, ${selected.gradient.from}, ${selected.gradient.to})`,
                }}
              >
                {selected.label}
              </h1>
              <span className="font-mono-tech text-xs text-[#8D95A5]">
                {selected.prefix}
              </span>
            </div>
          </MaskedSlideText>

          {/* 4 Interactive Hairline Stats */}
          <div className="flex flex-wrap items-center gap-x-5 gap-y-2 pt-1.5 border-t border-white/[0.1]">
            <button
              type="button"
              onClick={() =>
                setDetailPanel((p) => (p === 'health' ? null : 'health'))
              }
              className="group text-left rivalz-focus"
            >
              <span className="block font-mono-tech text-[9px] uppercase tracking-[0.16em] text-[#8D95A5] group-hover:text-[#E2E6EF]">
                Hearts
              </span>
              <span className="font-mono-tech text-sm tabular-nums text-[#E2E6EF]">
                {selected.perksAvailable
                  ? `${formatRankStat(selected.hearts, ' ♥')}`
                  : '—'}
              </span>
            </button>

            <button
              type="button"
              onClick={() => setDetailPanel((p) => (p === 'xp' ? null : 'xp'))}
              className="group text-left rivalz-focus"
            >
              <span className="block font-mono-tech text-[9px] uppercase tracking-[0.16em] text-[#8D95A5] group-hover:text-[#E2E6EF]">
                XP
              </span>
              <span className="font-mono-tech text-sm tabular-nums text-[#E2E6EF]">
                {selected.perksAvailable
                  ? `${formatRankStat(selected.xpMultiplier, 'x')}`
                  : '—'}
              </span>
            </button>

            <button
              type="button"
              onClick={() =>
                setDetailPanel((p) => (p === 'potion' ? null : 'potion'))
              }
              className="group text-left rivalz-focus"
            >
              <span className="block font-mono-tech text-[9px] uppercase tracking-[0.16em] text-[#8D95A5] group-hover:text-[#E2E6EF]">
                Potion
              </span>
              <span className="font-mono-tech text-sm tabular-nums text-[#E2E6EF]">
                {selected.perksAvailable
                  ? `${formatRankStat(selected.potionMultiplier, 'x', 2)}`
                  : '—'}
              </span>
            </button>

            <button
              type="button"
              onClick={() =>
                setDetailPanel((p) => (p === 'storage' ? null : 'storage'))
              }
              className="group text-left rivalz-focus"
            >
              <span className="block font-mono-tech text-[9px] uppercase tracking-[0.16em] text-[#8D95A5] group-hover:text-[#E2E6EF]">
                /inv
              </span>
              <span className="font-mono-tech text-sm tabular-nums text-[#E2E6EF]">
                {selected.perksAvailable
                  ? `${selected.extraInventorySlots} / 54`
                  : '—'}
              </span>
            </button>

            {selected.hammerEligible && (
              <span className="font-mono-tech text-[10px] uppercase tracking-[0.16em] text-[#F2BC45]">
                Hierarchy Hammer
              </span>
            )}

            {!selected.perksAvailable && (
              <span className="font-mono-tech text-[10px] uppercase tracking-[0.14em] text-[#8D95A5]">
                Pending ranks.yml
              </span>
            )}
          </div>

          {/* Interactive Perk Visual Preview */}
          {detailPanel && (
            <div className="mt-2 pt-2.5 border-t border-white/[0.14] bg-[#06070A]/85 px-3 py-2.5 text-xs space-y-2">
              <div className="flex items-center justify-between gap-4">
                <span className="font-mono-tech text-[10px] uppercase tracking-[0.16em] text-[#F2BC45]">
                  {detailPanel === 'health' &&
                    (selected.perksAvailable
                      ? `${selected.hearts} Hearts · ${selected.maxHp} HP`
                      : 'Pending ranks.yml')}
                  {detailPanel === 'xp' && 'XP Multiplier'}
                  {detailPanel === 'potion' && 'Potion Duration'}
                  {detailPanel === 'storage' &&
                    (selected.perksAvailable
                      ? `/inv · ${unlockedSlots} / 54`
                      : 'Pending ranks.yml')}
                  {detailPanel === 'roulette' && 'Rank Roulette'}
                </span>
                <button
                  type="button"
                  onClick={() => setDetailPanel(null)}
                  aria-label="Close detail"
                  className="text-[#8D95A5] hover:text-[#E2E6EF]"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>

              {detailPanel === 'health' && selected.perksAvailable && (
                <div className="flex flex-wrap items-center gap-1">
                  {heartSlots.map((st, idx) => (
                    <PixelHeartIcon key={idx} state={st} />
                  ))}
                </div>
              )}

              {detailPanel === 'xp' && xpResult && (
                <div className="flex flex-wrap items-center gap-3 font-mono-tech text-[11px]">
                  <PixelXpOrbIcon pulseKey={xpOrbPulse} />
                  <label className="flex items-center gap-2 text-[#8D95A5]">
                    <span>Base {baseXp}</span>
                    <input
                      type="range"
                      min={1}
                      max={300}
                      value={baseXp}
                      onChange={(e) => setBaseXp(Number(e.target.value))}
                      className="accent-[#F2BC45] w-20"
                    />
                  </label>
                  <span className="text-[#E2E6EF] tabular-nums">
                    → {xpResult.rounded} XP
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      setCollectedXp((v) => v + xpResult.rounded);
                      setXpOrbPulse((p) => p + 1);
                      onEmitAudio({
                        sound: 'PLAYER_LEVELUP',
                        volume: 0.45,
                        pitch: 1.25,
                        tick: 0,
                      });
                    }}
                    className="text-[#4ADE80] underline underline-offset-4"
                  >
                    + Collect ({collectedXp})
                  </button>
                </div>
              )}

              {detailPanel === 'potion' && potionResultSec !== null && (
                <div className="flex flex-wrap items-center gap-3 font-mono-tech text-[11px]">
                  <img
                    src={minecraftAssetEngine.getSpriteUrl('minecraft:potion')}
                    alt=""
                    aria-hidden="true"
                    className="pixel-art w-5 h-5"
                  />
                  <label className="flex items-center gap-2 text-[#8D95A5]">
                    <span>{basePotionSec}s</span>
                    <input
                      type="range"
                      min={15}
                      max={480}
                      step={5}
                      value={basePotionSec}
                      onChange={(e) => setBasePotionSec(Number(e.target.value))}
                      className="accent-[#F2BC45] w-20"
                    />
                  </label>
                  <span className="text-[#E2E6EF] tabular-nums">
                    → {potionResultSec}s
                  </span>
                  <label className="flex items-center gap-1.5 text-[#8D95A5] cursor-pointer">
                    <input
                      type="checkbox"
                      checked={excludedPotion}
                      onChange={(e) => setExcludedPotion(e.target.checked)}
                      className="accent-[#F2BC45]"
                    />
                    <span>Excluded</span>
                  </label>
                </div>
              )}

              {detailPanel === 'storage' && selected.perksAvailable && (
                <div className="space-y-2">
                  <div className="grid grid-cols-9 gap-0.5 w-fit">
                    {Array.from({ length: 54 }).map((_, idx) => {
                      const unlocked = idx < unlockedSlots;
                      return (
                        <div
                          key={idx}
                          className={`w-4 h-4 flex items-center justify-center border text-[8px] ${
                            unlocked
                              ? 'border-white/20 bg-white/[0.06]'
                              : 'border-red-500/25 bg-red-950/20 text-red-400/70'
                          }`}
                        >
                          {unlocked ? (
                            idx === 0 && !deathDropPreview ? (
                              <img
                                src={minecraftAssetEngine.getSpriteUrl('minecraft:enchanted_golden_apple')}
                                alt=""
                                className="pixel-art w-3 h-3"
                              />
                            ) : idx === 1 && !deathDropPreview ? (
                              <img
                                src={minecraftAssetEngine.getSpriteUrl('minecraft:emerald')}
                                alt=""
                                className="pixel-art w-3 h-3"
                              />
                            ) : null
                          ) : (
                            '×'
                          )}
                        </div>
                      );
                    })}
                  </div>
                  <button
                    type="button"
                    onClick={() => setDeathDropPreview((v) => !v)}
                    className="font-mono-tech text-[10px] uppercase tracking-[0.12em] text-[#F2BC45] hover:underline"
                  >
                    {deathDropPreview ? 'Restore' : 'Death Drop'}
                  </button>
                </div>
              )}

              {detailPanel === 'roulette' && (
                <div className="flex flex-wrap items-center justify-between gap-3 font-mono-tech text-[11px]">
                  <span className="text-[#E2E6EF]">
                    {roulettePlayer}{' '}
                    <span className="text-[#8D95A5] tabular-nums">
                      ({rouletteSpin}/{RANK_REVEAL_TIMING.roulette.totalSpins})
                    </span>
                  </span>
                  <button
                    type="button"
                    onClick={triggerRoulette}
                    disabled={rouletteRunning}
                    className="text-[#F2BC45] uppercase tracking-[0.14em] disabled:opacity-40"
                  >
                    {rouletteRunning ? 'Spinning' : 'Spin'}
                  </button>
                </div>
              )}
            </div>
          )}
        </div>

        {/* Minimal Integrated Reveal + Roulette Triggers */}
        <div className="pointer-events-auto flex items-center gap-4 font-mono-tech text-[10px] uppercase tracking-[0.16em]">
          {revealBanner && (
            <span className="text-[#F2BC45]">{revealBanner}</span>
          )}
          <button
            type="button"
            onClick={triggerRankReveal}
            className="flex items-center gap-1.5 pb-0.5 border-b border-white/25 text-[#E2E6EF] hover:border-[#F2BC45] hover:text-[#F2BC45] transition-colors"
          >
            <Sparkles className="w-3 h-3" />
            <span>
              {revealRunning
                ? `${revealFrame + 1}/${RANK_REVEAL_TIMING.seasonStart.totalFrames}`
                : 'Rank Reveal'}
            </span>
          </button>
          <button
            type="button"
            onClick={() =>
              setDetailPanel((p) => (p === 'roulette' ? null : 'roulette'))
            }
            className="pb-0.5 border-b border-white/15 text-[#8D95A5] hover:text-[#E2E6EF] transition-colors"
          >
            Roulette
          </button>
        </div>
      </div>

      {/* BOTTOM CURVED 30-RANK ARCHIVE RULER */}
      <div className="pointer-events-none absolute inset-x-0 bottom-5 px-4 sm:px-8 lg:pl-44 lg:pr-12 z-30">
        <div className="pointer-events-auto mx-auto w-full max-w-[920px] flex items-center gap-3">
          <button
            type="button"
            aria-label="Previous rank"
            onClick={() => {
              playSfx('click');
              onStepCarousel(-1);
            }}
            className="p-1.5 text-[#8D95A5] hover:text-[#E2E6EF] transition-colors rivalz-focus"
          >
            <ChevronLeft className="w-4 h-4" />
          </button>

          <div
            role="tablist"
            aria-label="30 Rank Hierarchy Ruler"
            className="relative flex-1 h-9 flex items-center select-none"
          >
            <div
              aria-hidden="true"
              className="absolute inset-x-0 top-1/2 -translate-y-1/2 h-[1px] bg-white/[0.14]"
            />

            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-x-0 top-1/2 -translate-y-1/2 z-20"
            >
              <div
                ref={diamondRef}
                className="absolute top-1/2 -translate-y-1/2 -ml-[6px] w-[12px] h-[12px] will-change-transform"
                style={{
                  left: `${tiers.length > 1 ? (selectedIndex / (tiers.length - 1)) * 100 : 0}%`,
                }}
              >
                <span
                  className="block w-full h-full rotate-45 border transition-colors duration-200"
                  style={{
                    borderColor: selected.gradient.from,
                    backgroundColor: '#050507',
                    boxShadow: `0 0 10px ${selected.gradient.from}99`,
                  }}
                />
              </div>
            </div>

            <div className="relative z-10 flex w-full items-center justify-between">
              {tiers.map((tier, idx) => {
                const isSelected = idx === selectedIndex;
                const isLandmark =
                  tier.rank === 1 ||
                  tier.rank === 5 ||
                  tier.rank === 10 ||
                  tier.rank === 15 ||
                  tier.rank === 20 ||
                  tier.rank === 30 ||
                  tier.rank <= 0;
                return (
                  <button
                    key={tier.key}
                    type="button"
                    role="tab"
                    aria-selected={isSelected}
                    aria-label={tier.label}
                    onClick={() => {
                      playSfx('click');
                      onSelectIndex(idx);
                    }}
                    className="group relative flex h-8 flex-1 items-center justify-center focus-visible:outline-none"
                  >
                    <span
                      className={`block w-[1px] transition-all duration-150 ${
                        isSelected
                          ? 'h-3.5 opacity-0'
                          : isLandmark
                            ? 'h-2.5 bg-white/35 group-hover:bg-white'
                            : 'h-1.5 bg-white/15 group-hover:bg-white/60'
                      }`}
                    />
                    {isLandmark && (
                      <span
                        className={`pointer-events-none absolute -bottom-3 font-mono-tech text-[9px] tabular-nums transition-opacity ${
                          isSelected
                            ? 'opacity-100 text-[#E2E6EF]'
                            : 'opacity-45 group-hover:opacity-90 text-[#8D95A5]'
                        }`}
                      >
                        {tier.shortTag}
                      </span>
                    )}
                  </button>
                );
              })}
            </div>
          </div>

          <button
            type="button"
            aria-label="Next rank"
            onClick={() => {
              playSfx('click');
              onStepCarousel(1);
            }}
            className="p-1.5 text-[#8D95A5] hover:text-[#E2E6EF] transition-colors rivalz-focus"
          >
            <ChevronRight className="w-4 h-4" />
          </button>
        </div>
      </div>
    </>
  );
};
