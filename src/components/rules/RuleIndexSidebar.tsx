import React from 'react';
import { ChevronDown, ChevronLeft, ChevronRight, X } from 'lucide-react';
import type { RuleCategory } from '../../data/rules.data';
import { minecraftAssetEngine } from '../../engine/minecraft/MinecraftAssetRegistry';

interface RuleIndexSidebarProps {
  categories: readonly RuleCategory[];
  activeSlug: string;
  readAllMode: boolean;
  matchedSlugs: ReadonlySet<string>;
  hasActiveSearch: boolean;
  onSelectCategory: (slug: string) => void;
  mobileDrawerOpen: boolean;
  onToggleMobileDrawer: (open: boolean) => void;
  onStepCategory: (delta: -1 | 1) => void;
}

export const RuleIndexSidebar: React.FC<RuleIndexSidebarProps> = ({
  categories,
  activeSlug,
  readAllMode,
  matchedSlugs,
  hasActiveSearch,
  onSelectCategory,
  mobileDrawerOpen,
  onToggleMobileDrawer,
  onStepCategory,
}) => {
  const activeCat =
    categories.find((c) => c.slug === activeSlug) ?? categories[0];

  return (
    <>
      {/* Desktop Persistent Editorial Index */}
      <aside
        aria-label="Rulebook category index"
        className="hidden lg:block lg:col-span-4 xl:col-span-4"
      >
        <div className="sticky top-28 border-t border-white/[0.10]">
          <div className="flex items-center justify-between py-3 border-b border-white/[0.08]">
            <span className="font-mono-tech text-[11px] uppercase tracking-[0.18em] text-[#726E7C]">
              Index · 15 Sections
            </span>
            {hasActiveSearch && (
              <span className="font-mono-tech text-[10px] uppercase tracking-[0.14em] text-[#A855F7] tabular-nums">
                {matchedSlugs.size} Matched
              </span>
            )}
          </div>

          <nav className="divide-y divide-white/[0.06]">
            {categories.map((cat) => {
              const isActive = !readAllMode && cat.slug === activeSlug;
              const isMatch = hasActiveSearch && matchedSlugs.has(cat.slug);
              const isDimmed = hasActiveSearch && !isMatch;

              return (
                <button
                  key={cat.slug}
                  type="button"
                  onClick={() => onSelectCategory(cat.slug)}
                  aria-current={isActive ? 'page' : undefined}
                  data-cursor="clickable"
                  className={`group relative w-full flex items-center justify-between gap-3 py-2.5 px-2 text-left transition-colors duration-150 rivalz-focus ${
                    isActive
                      ? 'bg-[#8429E8]/[0.10] text-[#FFFFFF]'
                      : isDimmed
                        ? 'text-[#524E5B] hover:text-[#A4A0AC] hover:bg-white/[0.02]'
                        : 'text-[#A4A0AC] hover:text-[#FFFFFF] hover:bg-white/[0.025]'
                  }`}
                >
                  {/* Restrained 1px purple hairline marker on active item */}
                  <span
                    aria-hidden="true"
                    className={`absolute left-0 top-1.5 bottom-1.5 w-[2px] transition-opacity duration-150 ${
                      isActive ? 'bg-[#A855F7] opacity-100' : 'opacity-0'
                    }`}
                  />

                  <span className="flex items-center gap-3 min-w-0 pl-1.5">
                    <span
                      className={`font-mono-tech text-[11px] tabular-nums shrink-0 ${
                        isActive
                          ? 'text-[#A855F7]'
                          : isMatch
                            ? 'text-[#C084FC]'
                            : 'text-[#726E7C]'
                      }`}
                    >
                      {cat.number}
                    </span>
                    <img
                      src={minecraftAssetEngine.getSpriteUrl(cat.iconId)}
                      alt=""
                      width={16}
                      height={16}
                      aria-hidden="true"
                      className={`pixel-art h-4 w-4 shrink-0 select-none transition-opacity ${
                        isActive ? 'opacity-100' : 'opacity-70 group-hover:opacity-100'
                      }`}
                    />
                    <span className="truncate text-[13px] font-medium tracking-[-0.01em]">
                      {cat.title}
                    </span>
                  </span>

                  {isMatch && (
                    <span className="font-mono-tech text-[9px] uppercase tracking-[0.14em] text-[#A855F7] shrink-0">
                      Hit
                    </span>
                  )}
                </button>
              );
            })}
          </nav>
        </div>
      </aside>

      {/* Mobile Compact Category Selector + Drawer */}
      <div className="lg:hidden mb-6">
        <div className="flex items-center gap-2 border border-white/[0.12] bg-[#060609] p-1.5">
          <button
            type="button"
            onClick={() => onToggleMobileDrawer(!mobileDrawerOpen)}
            aria-expanded={mobileDrawerOpen}
            className="flex-1 min-h-[44px] px-3 flex items-center justify-between gap-2 text-left text-sm font-medium text-[#FFFFFF]"
          >
            <span className="flex items-center gap-2.5 min-w-0">
              <span className="font-mono-tech text-xs text-[#A855F7] tabular-nums shrink-0">
                {activeCat.number} / 15
              </span>
              <img
                src={minecraftAssetEngine.getSpriteUrl(activeCat.iconId)}
                alt=""
                width={16}
                height={16}
                aria-hidden="true"
                className="pixel-art h-4 w-4 shrink-0"
              />
              <span className="truncate">{activeCat.title}</span>
            </span>
            <ChevronDown
              size={16}
              className={`shrink-0 text-[#A4A0AC] transition-transform duration-200 ${
                mobileDrawerOpen ? 'rotate-180' : ''
              }`}
            />
          </button>

          <div className="flex items-center border-l border-white/[0.10] pl-1.5 gap-1">
            <button
              type="button"
              onClick={() => onStepCategory(-1)}
              aria-label="Previous rule category"
              className="w-11 h-11 flex items-center justify-center border border-white/[0.08] text-[#D4D0DC] hover:text-white active:bg-white/5"
            >
              <ChevronLeft size={16} />
            </button>
            <button
              type="button"
              onClick={() => onStepCategory(1)}
              aria-label="Next rule category"
              className="w-11 h-11 flex items-center justify-center border border-white/[0.08] text-[#D4D0DC] hover:text-white active:bg-white/5"
            >
              <ChevronRight size={16} />
            </button>
          </div>
        </div>

        {mobileDrawerOpen && (
          <div className="mt-2 border border-white/[0.14] bg-[#060609] divide-y divide-white/[0.06]">
            <div className="flex items-center justify-between px-3 py-2.5">
              <span className="font-mono-tech text-[10px] uppercase tracking-[0.16em] text-[#726E7C]">
                Select Rule Category
              </span>
              <button
                type="button"
                onClick={() => onToggleMobileDrawer(false)}
                aria-label="Close category selector"
                className="p-1 text-[#A4A0AC] hover:text-white"
              >
                <X size={14} />
              </button>
            </div>
            <div className="max-h-[52vh] overflow-y-auto divide-y divide-white/[0.06]">
              {categories.map((cat) => {
                const isActive = !readAllMode && cat.slug === activeSlug;
                const isMatch = hasActiveSearch && matchedSlugs.has(cat.slug);
                return (
                  <button
                    key={cat.slug}
                    type="button"
                    onClick={() => {
                      onSelectCategory(cat.slug);
                      onToggleMobileDrawer(false);
                    }}
                    className={`w-full min-h-[44px] px-3 py-2.5 flex items-center justify-between text-left ${
                      isActive
                        ? 'bg-[#8429E8]/15 text-[#FFFFFF]'
                        : 'text-[#D4D0DC] hover:bg-white/[0.03]'
                    }`}
                  >
                    <span className="flex items-center gap-3 min-w-0">
                      <span className="font-mono-tech text-xs text-[#A855F7] tabular-nums">
                        {cat.number}
                      </span>
                      <img
                        src={minecraftAssetEngine.getSpriteUrl(cat.iconId)}
                        alt=""
                        width={16}
                        height={16}
                        aria-hidden="true"
                        className="pixel-art h-4 w-4 shrink-0"
                      />
                      <span className="text-sm font-medium truncate">
                        {cat.title}
                      </span>
                    </span>
                    {isMatch && (
                      <span className="font-mono-tech text-[10px] uppercase tracking-[0.12em] text-[#A855F7]">
                        Match
                      </span>
                    )}
                  </button>
                );
              })}
            </div>
          </div>
        )}
      </div>
    </>
  );
};
