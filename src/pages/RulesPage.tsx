import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useLocation, useSearchParams } from 'react-router-dom';
import {
  BookOpen,
  Check,
  ChevronLeft,
  ChevronRight,
  Layers,
  Link2,
  Search,
  X,
} from 'lucide-react';
import { RivalzLogo } from '../components/brand/RivalzLogo';
import { MaskedSlideText } from '../components/corrupted/corruptions/MaskedSlideText';
import { DiscordInviteDialog } from '../components/navigation/DiscordInviteDialog';
import { HighlightedRuleText } from '../components/rules/HighlightedRuleText';
import { RuleIndexSidebar } from '../components/rules/RuleIndexSidebar';
import { RuleVisualizationBlock } from '../components/rules/RuleVisualizations';
import { CharacterReveal } from '../components/typography/EditorialText';
import { Button } from '../components/ui/Button';
import {
  findRuleCategoryByParam,
  OFFICIAL_RULES_INTRO,
  RULE_CATEGORIES,
  searchRuleCategories,
  type RuleCategory,
} from '../data/rules.data';
import { useAudio } from '../engine/audio/AudioContext';
import { bindInteractiveDisplayHeading } from '../engine/interaction/InteractiveTypographyController';
import { minecraftAssetEngine } from '../engine/minecraft/MinecraftAssetRegistry';
import { usePerformance } from '../engine/performance/PerformanceContext';

interface RuleCategoryArticleProps {
  category: RuleCategory;
  searchQuery: string;
  navDirection: 1 | -1;
  reducedMotion: boolean;
  isTouchDevice: boolean;
  singleMode: boolean;
  onOpenDiscordDialog: () => void;
}

const RuleCategoryArticle: React.FC<RuleCategoryArticleProps> = ({
  category,
  searchQuery,
  navDirection,
  reducedMotion,
  isTouchDevice,
  singleMode,
  onOpenDiscordDialog,
}) => {
  const headingRef = useRef<HTMLHeadingElement>(null);

  useEffect(() => {
    if (reducedMotion || isTouchDevice || !headingRef.current) return;
    return bindInteractiveDisplayHeading(headingRef.current, {
      maxTrackingShiftPx: 1.4,
    });
  }, [category.slug, reducedMotion, isTouchDevice]);

  return (
    <article
      id={category.slug}
      aria-labelledby={`rule-heading-${category.slug}`}
      className={singleMode ? '' : 'border-t border-white/[0.10] pt-12 first:border-t-0 first:pt-0'}
    >
      {/* Category Header Row: Oversized Numeral + Authentic Sprite + Transformed Title */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-6 border-b border-white/[0.08] pb-6">
        <div className="flex items-end gap-5">
          {singleMode ? (
            <MaskedSlideText
              textKey={category.number}
              direction={navDirection}
              reducedMotion={reducedMotion}
              className="shrink-0"
            >
              <span className="block min-w-[5.25rem] sm:min-w-[6.75rem] py-1.5 px-1.5 font-minecraft font-bold text-[4rem] sm:text-[5rem] md:text-[6.25rem] leading-[1.08] tracking-[-0.02em] text-[#FFFFFF] tabular-nums select-none">
                {category.number}
              </span>
            </MaskedSlideText>
          ) : (
            <span className="block shrink-0 min-w-[4.75rem] sm:min-w-[6rem] py-1.5 px-1 font-minecraft font-bold text-[3.5rem] sm:text-[4.5rem] leading-[1.08] tracking-[-0.02em] text-[#FFFFFF] tabular-nums select-none">
              {category.number}
            </span>
          )}

          <div className="pb-1">
            <div className="font-mono-tech text-[11px] uppercase tracking-[0.16em] text-[#A855F7] mb-1.5">
              Section {category.number} · {category.subtitle}
            </div>
            {singleMode ? (
              <MaskedSlideText
                textKey={category.slug}
                direction={navDirection}
                reducedMotion={reducedMotion}
              >
                <h2
                  ref={headingRef}
                  id={`rule-heading-${category.slug}`}
                  data-interactive-typo="true"
                  className="font-minecraft text-2xl sm:text-3xl md:text-4xl font-bold tracking-[-0.01em] text-[#FFFFFF]"
                >
                  <HighlightedRuleText text={category.title} query={searchQuery} />
                </h2>
              </MaskedSlideText>
            ) : (
              <h2
                ref={headingRef}
                id={`rule-heading-${category.slug}`}
                data-interactive-typo="true"
                className="font-minecraft text-2xl sm:text-3xl font-bold tracking-[-0.01em] text-[#FFFFFF]"
              >
                <HighlightedRuleText text={category.title} query={searchQuery} />
              </h2>
            )}
          </div>
        </div>

        {/* Synchronized Authentic Minecraft Sprite */}
        <div className="flex items-center gap-3 self-start sm:self-end shrink-0 border border-white/[0.10] bg-[#060609] px-3 py-2">
          <img
            src={minecraftAssetEngine.getSpriteUrl(category.iconId)}
            alt={category.iconAlt}
            width={16}
            height={16}
            className="pixel-art h-7 w-7 select-none"
          />
          <span className="font-mono-tech text-[10px] uppercase tracking-[0.14em] text-[#A4A0AC]">
            {category.iconAlt}
          </span>
        </div>
      </div>

      {/* Category Editorial Summary */}
      <div className="mt-6 pb-6 border-b border-white/[0.06]">
        <p className="rivalz-rules-copy max-w-[66ch] text-base md:text-[17px] leading-[1.68] text-[#E4E1EA] font-medium">
          <HighlightedRuleText text={category.summary} query={searchQuery} />
        </p>
      </div>

      {/* Primary Rules List — Strictly Selectable Editorial Column */}
      <ol className="mt-6 space-y-4 max-w-[66ch]">
        {category.rules.map((ruleText, idx) => (
          <li
            key={idx}
            className="flex items-start gap-4 border-b border-white/[0.05] pb-4 last:border-b-0 last:pb-0"
          >
            <span className="font-mono-tech text-[11px] tabular-nums text-[#726E7C] pt-1.5 shrink-0 select-none">
              {category.number}.{String(idx + 1).padStart(2, '0')}
            </span>
            <p className="rivalz-rules-copy text-[15px] md:text-base leading-[1.72] text-[#C8C4D0]">
              <HighlightedRuleText text={ruleText} query={searchQuery} />
            </p>
          </li>
        ))}
      </ol>

      {/* Optional Structured Subsections */}
      {category.subsections && category.subsections.length > 0 && (
        <div className="mt-7 space-y-4 max-w-[66ch]">
          {category.subsections.map((sub) => (
            <div
              key={sub.id}
              className="border border-white/[0.08] bg-[#050508] p-4 sm:p-5"
            >
              <h3 className="font-mono-tech text-[11px] uppercase tracking-[0.16em] text-[#A855F7] mb-3">
                <HighlightedRuleText text={sub.heading} query={searchQuery} />
              </h3>
              <ul className="rivalz-rules-copy space-y-2 text-sm leading-relaxed text-[#D4D0DC]">
                {sub.items.map((item, i) => (
                  <li key={i} className="flex items-start gap-2.5">
                    <span className="text-[#8429E8] select-none" aria-hidden="true">
                      —
                    </span>
                    <span>
                      <HighlightedRuleText text={item} query={searchQuery} />
                    </span>
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </div>
      )}

      {/* Rule-Specific Authentic Visualizations */}
      <RuleVisualizationBlock
        kind={category.visualization}
        categorySlug={category.slug}
        onOpenDiscordDialog={onOpenDiscordDialog}
      />
    </article>
  );
};

export const RulesPage: React.FC = () => {
  const { capabilities } = usePerformance();
  const { playSfx } = useAudio();
  const location = useLocation();
  const [searchParams, setSearchParams] = useSearchParams();

  // Resolve initial section from ?section=... or #hash cleanly
  const initialCategory = useMemo(() => {
    const byQuery = findRuleCategoryByParam(searchParams.get('section'));
    if (byQuery) return byQuery;
    const byHash = findRuleCategoryByParam(location.hash);
    if (byHash) return byHash;
    return RULE_CATEGORIES[0];
  }, [searchParams, location.hash]);

  const readAllMode = searchParams.get('mode') === 'all';
  const activeSlug = initialCategory.slug;

  const [navDirection, setNavDirection] = useState<1 | -1>(1);
  const [searchQuery, setSearchQuery] = useState('');
  const [mobileDrawerOpen, setMobileDrawerOpen] = useState(false);
  const [discordOpen, setDiscordOpen] = useState(false);
  const [copiedLink, setCopiedLink] = useState(false);

  const searchMatches = useMemo(
    () => searchRuleCategories(searchQuery),
    [searchQuery],
  );
  const hasActiveSearch = searchQuery.trim().length > 0;
  const matchedSlugs = useMemo(
    () => new Set(searchMatches.map((m) => m.category.slug)),
    [searchMatches],
  );

  const selectCategory = useCallback(
    (nextSlug: string, opts?: { preserveMode?: boolean }) => {
      const target = findRuleCategoryByParam(nextSlug);
      if (!target) return;

      const currentIdx =
        RULE_CATEGORIES.findIndex((c) => c.slug === activeSlug) ?? 0;
      const nextIdx = target.index - 1;
      setNavDirection(nextIdx >= currentIdx ? 1 : -1);

      playSfx('click');

      setSearchParams(
        (prev) => {
          const next = new URLSearchParams(prev);
          next.set('section', target.slug);
          if (!opts?.preserveMode) {
            next.delete('mode');
          }
          return next;
        },
        { replace: false },
      );
    },
    [activeSlug, playSfx, setSearchParams],
  );

  const toggleReadAll = useCallback(() => {
    playSfx('click');
    setSearchParams(
      (prev) => {
        const next = new URLSearchParams(prev);
        if (next.get('mode') === 'all') {
          next.delete('mode');
        } else {
          next.set('mode', 'all');
        }
        return next;
      },
      { replace: false },
    );
  }, [playSfx, setSearchParams]);

  const stepCategory = useCallback(
    (delta: -1 | 1) => {
      const currentIdx = RULE_CATEGORIES.findIndex((c) => c.slug === activeSlug);
      const safeIdx = currentIdx >= 0 ? currentIdx : 0;
      const nextIdx =
        (safeIdx + delta + RULE_CATEGORIES.length) % RULE_CATEGORIES.length;
      setNavDirection(delta);
      selectCategory(RULE_CATEGORIES[nextIdx].slug);
    },
    [activeSlug, selectCategory],
  );

  // When search returns results and active category isn't in the match set, jump cleanly in single mode
  useEffect(() => {
    if (!hasActiveSearch || readAllMode || searchMatches.length === 0) return;
    if (!matchedSlugs.has(activeSlug)) {
      const top = searchMatches[0].category;
      const currentIdx = RULE_CATEGORIES.findIndex((c) => c.slug === activeSlug);
      setNavDirection(top.index - 1 >= currentIdx ? 1 : -1);
      setSearchParams(
        (prev) => {
          const next = new URLSearchParams(prev);
          next.set('section', top.slug);
          return next;
        },
        { replace: true },
      );
    }
  }, [
    hasActiveSearch,
    readAllMode,
    searchMatches,
    matchedSlugs,
    activeSlug,
    setSearchParams,
  ]);

  const handleCopyDeepLink = useCallback(async () => {
    try {
      const url = `${window.location.origin}/rules?section=${activeSlug}`;
      await navigator.clipboard.writeText(url);
      setCopiedLink(true);
      window.setTimeout(() => setCopiedLink(false), 1800);
    } catch {
      // Clipboard API unavailable in restricted frames — ignore silently
    }
  }, [activeSlug]);

  const displayedReadAllCategories = useMemo(() => {
    if (!hasActiveSearch) return RULE_CATEGORIES;
    return searchMatches.map((m) => m.category);
  }, [hasActiveSearch, searchMatches]);

  return (
    <div className="min-h-screen bg-[#07060A] text-[#F5F3F8]">
      <DiscordInviteDialog
        open={discordOpen}
        onClose={() => setDiscordOpen(false)}
      />

      {/* Compact Editorial Opening — Direct access to rulebook without scroll lock */}
      <header className="mx-auto max-w-[1360px] px-5 pt-24 pb-8 md:px-10 md:pt-28 md:pb-10 border-b border-white/[0.07]">
        <div className="flex flex-wrap items-center justify-between gap-4 mb-6">
          <div className="flex items-center gap-4">
            <RivalzLogo size="sm" />
            <span className="h-4 w-px bg-white/[0.12]" aria-hidden="true" />
            <span className="font-mono-tech text-[11px] uppercase tracking-[0.16em] text-[#A855F7]">
              Official Manifesto · 01–15
            </span>
          </div>

          <span className="font-mono-tech text-[11px] uppercase tracking-[0.14em] text-[#726E7C]">
            RivalzSmp Competitive Charter
          </span>
        </div>

        <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-6">
          <div>
            <CharacterReveal
              text="RULES."
              as="h1"
              personality="experimental"
              splitBy="char"
              staggerSec={0.032}
              className="font-minecraft font-bold text-[clamp(3.75rem,9.5vw,7.5rem)] leading-[1.04] py-1 tracking-[-0.01em] text-[#FFFFFF] uppercase"
              fragmentOnExit
            />
          </div>

          <p className="rivalz-rules-copy max-w-[42ch] text-sm sm:text-base leading-relaxed text-[#C8C4D0] pb-1">
            {OFFICIAL_RULES_INTRO}
          </p>
        </div>

        {/* Search & Reading Mode Utility Strip */}
        <div className="mt-8 pt-5 border-t border-white/[0.08] flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3">
          <div className="relative flex-1 max-w-md">
            <Search
              size={15}
              className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-[#726E7C]"
              aria-hidden="true"
            />
            <input
              type="search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Escape') setSearchQuery('');
              }}
              placeholder="Search rules, items, codes (e.g. elytra, VLOG, 60s, IOU)..."
              aria-label="Search official RivalzSmp rules"
              className="w-full min-h-[44px] bg-[#060609] border border-white/[0.12] focus:border-[#A855F7] focus:outline-none pl-10 pr-10 text-sm text-[#FFFFFF] placeholder:text-[#726E7C] transition-colors"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => setSearchQuery('')}
                aria-label="Clear search query"
                className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1.5 text-[#A4A0AC] hover:text-white"
              >
                <X size={14} />
              </button>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            {hasActiveSearch && (
              <span className="font-mono-tech text-[11px] uppercase tracking-[0.14em] text-[#A855F7] px-2">
                {searchMatches.length === 0
                  ? 'No Matches'
                  : `${searchMatches.length} Category ${searchMatches.length === 1 ? 'Match' : 'Matches'}`}
              </span>
            )}

            <button
              type="button"
              onClick={toggleReadAll}
              data-cursor="clickable"
              className={`inline-flex items-center gap-2 min-h-[44px] px-4 border text-xs font-mono-tech uppercase tracking-[0.14em] transition-colors ${
                readAllMode
                  ? 'border-[#A855F7] bg-[#8429E8]/20 text-[#FFFFFF]'
                  : 'border-white/[0.12] bg-[#060609] text-[#D4D0DC] hover:text-white hover:border-white/25'
              }`}
            >
              {readAllMode ? <Layers size={14} /> : <BookOpen size={14} />}
              <span>{readAllMode ? 'Single View' : 'Read All (01–15)'}</span>
            </button>
          </div>
        </div>

        {/* Instant Search Match Chips when multiple categories match */}
        {hasActiveSearch && searchMatches.length > 0 && !readAllMode && (
          <div className="mt-3 flex flex-wrap items-center gap-1.5">
            <span className="font-mono-tech text-[10px] uppercase tracking-[0.14em] text-[#726E7C] mr-1">
              Jump to match:
            </span>
            {searchMatches.slice(0, 6).map((m) => {
              const active = m.category.slug === activeSlug;
              return (
                <button
                  key={m.category.slug}
                  type="button"
                  onClick={() => selectCategory(m.category.slug)}
                  data-cursor="clickable"
                  className={`px-2.5 py-1 border font-mono-tech text-[11px] transition-colors ${
                    active
                      ? 'border-[#A855F7] bg-[#8429E8]/20 text-[#FFFFFF]'
                      : 'border-white/[0.10] bg-[#060609] text-[#A4A0AC] hover:text-white'
                  }`}
                >
                  {m.category.number} · {m.category.title}
                </button>
              );
            })}
          </div>
        )}
      </header>

      {/* Main Two-Column Rulebook Layout */}
      <main className="mx-auto max-w-[1360px] px-5 py-10 md:px-10 md:py-14">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-12 items-start">
          <RuleIndexSidebar
            categories={RULE_CATEGORIES}
            activeSlug={activeSlug}
            readAllMode={readAllMode}
            matchedSlugs={matchedSlugs}
            hasActiveSearch={hasActiveSearch}
            onSelectCategory={(slug) => selectCategory(slug)}
            mobileDrawerOpen={mobileDrawerOpen}
            onToggleMobileDrawer={setMobileDrawerOpen}
            onStepCategory={stepCategory}
          />

          <section
            aria-label="Rule category content"
            className="lg:col-span-8 xl:col-span-8 min-w-0"
          >
            {readAllMode ? (
              displayedReadAllCategories.length > 0 ? (
                <div className="space-y-14">
                  {displayedReadAllCategories.map((cat) => (
                    <RuleCategoryArticle
                      key={cat.slug}
                      category={cat}
                      searchQuery={searchQuery}
                      navDirection={1}
                      reducedMotion={capabilities.reducedMotion}
                      isTouchDevice={capabilities.isTouchDevice}
                      singleMode={false}
                      onOpenDiscordDialog={() => setDiscordOpen(true)}
                    />
                  ))}
                </div>
              ) : (
                <div className="border border-white/[0.10] bg-[#060609] p-8 text-center">
                  <p className="rivalz-rules-copy text-sm text-[#A4A0AC]">
                    No rules matched &ldquo;{searchQuery}&rdquo;. Clear the search filter to read all 15 categories.
                  </p>
                  <div className="mt-4">
                    <Button
                      variant="outlined"
                      onClick={() => setSearchQuery('')}
                    >
                      Clear Search
                    </Button>
                  </div>
                </div>
              )
            ) : (
              <>
                {hasActiveSearch && searchMatches.length === 0 && (
                  <div className="mb-6 border border-white/[0.10] bg-[#060609] px-4 py-3 flex items-center justify-between gap-3">
                    <span className="rivalz-rules-copy text-xs text-[#A4A0AC]">
                      No matches found for &ldquo;{searchQuery}&rdquo;. Showing current section.
                    </span>
                    <button
                      type="button"
                      onClick={() => setSearchQuery('')}
                      className="font-mono-tech text-[11px] uppercase tracking-[0.14em] text-[#A855F7] hover:text-white"
                    >
                      Reset
                    </button>
                  </div>
                )}

                <RuleCategoryArticle
                  category={initialCategory}
                  searchQuery={searchQuery}
                  navDirection={navDirection}
                  reducedMotion={capabilities.reducedMotion}
                  isTouchDevice={capabilities.isTouchDevice}
                  singleMode
                  onOpenDiscordDialog={() => setDiscordOpen(true)}
                />

                {/* Bottom Editorial Pager & Direct Section Link */}
                <footer className="mt-12 pt-6 border-t border-white/[0.10] flex flex-wrap items-center justify-between gap-4">
                  <div className="flex items-center gap-2">
                    <Button
                      variant="outlined"
                      onClick={() => stepCategory(-1)}
                    >
                      <ChevronLeft size={15} />
                      <span>Previous</span>
                    </Button>
                    <Button
                      variant="outlined"
                      onClick={() => stepCategory(1)}
                    >
                      <span>Next</span>
                      <ChevronRight size={15} />
                    </Button>
                  </div>

                  <button
                    type="button"
                    onClick={() => void handleCopyDeepLink()}
                    data-cursor="copy"
                    className="inline-flex items-center gap-2 min-h-[44px] px-4 border border-white/[0.10] bg-[#060609] text-xs font-mono-tech uppercase tracking-[0.14em] text-[#A4A0AC] hover:text-white hover:border-white/25 transition-colors"
                  >
                    {copiedLink ? <Check size={14} className="text-[#4ADE80]" /> : <Link2 size={14} />}
                    <span>{copiedLink ? 'Section Link Copied' : `Copy #${initialCategory.number} Link`}</span>
                  </button>
                </footer>
              </>
            )}
          </section>
        </div>
      </main>
    </div>
  );
};
