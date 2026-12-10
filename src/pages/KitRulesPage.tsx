import React from 'react';
import { ArrowLeft } from 'lucide-react';
import { RivalzLogo } from '../components/brand/RivalzLogo';
import { CharacterReveal } from '../components/typography/EditorialText';
import { Button } from '../components/ui/Button';
import { KIT_RULE_SECTIONS, KIT_RULES_INTRO } from '../data/kit-rules.data';

export const KitRulesPage: React.FC = () => {
  return (
    <div className="min-h-screen bg-[#000000] text-[#F4F2F7]">
      {/* Compact Editorial Opening matching RulesPage */}
      <header className="mx-auto max-w-[1360px] px-5 pt-24 pb-8 md:px-10 md:pt-28 md:pb-10 border-b border-white/[0.10]">
        <div className="flex flex-wrap items-center justify-between gap-4 mb-6">
          <div className="flex items-center gap-4">
            <RivalzLogo size="sm" />
            <span className="h-4 w-px bg-white/[0.14]" aria-hidden="true" />
            <span className="font-mono-tech text-[11px] uppercase tracking-[0.18em] text-[#A855F7]">
              Competitive Kit Rules · 01–07
            </span>
          </div>

          <Button variant="textLink" to="/rules?section=competitive-kit-rules">
            <ArrowLeft size={14} />
            <span>Back to Server Rules</span>
          </Button>
        </div>

        <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-6">
          <div>
            <CharacterReveal
              text="KIT RULES."
              as="h1"
              personality="experimental"
              splitBy="char"
              staggerSec={0.032}
              className="font-['Anton',sans-serif] text-[clamp(4.25rem,11vw,8.5rem)] leading-[0.86] tracking-[-0.02em] text-[#FFFFFF] uppercase"
              fragmentOnExit
            />
          </div>

          <p className="rivalz-rules-copy max-w-[42ch] text-sm sm:text-base leading-relaxed text-[#C8C4D0] pb-1">
            {KIT_RULES_INTRO}
          </p>
        </div>
      </header>

      {/* Main Two-Column Editorial Layout matching RulesPage */}
      <main className="mx-auto max-w-[1360px] px-5 py-10 md:px-10 md:py-14">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-12 items-start">
          {/* Desktop Sticky Section Index */}
          <aside
            aria-label="Competitive kit rules index"
            className="hidden lg:block lg:col-span-4 xl:col-span-4"
          >
            <div className="sticky top-28 border-t border-white/[0.10]">
              <div className="py-3 border-b border-white/[0.08]">
                <span className="font-mono-tech text-[11px] uppercase tracking-[0.18em] text-[#726E7C]">
                  Index · 07 Sections
                </span>
              </div>

              <nav className="divide-y divide-white/[0.06]">
                {KIT_RULE_SECTIONS.map((section) => (
                  <a
                    key={section.slug}
                    href={`#${section.slug}`}
                    className="group flex items-center gap-3 py-2.5 px-2 text-[#A4A0AC] hover:text-[#FFFFFF] hover:bg-white/[0.025] transition-colors"
                  >
                    <span className="font-mono-tech text-[11px] tabular-nums text-[#A855F7] shrink-0">
                      {section.number}
                    </span>
                    <span className="truncate text-[13px] font-medium tracking-[-0.01em]">
                      {section.title}
                    </span>
                  </a>
                ))}
              </nav>
            </div>
          </aside>

          {/* Primary Editorial Content */}
          <section
            aria-label="Competitive Kit Rules"
            className="lg:col-span-8 xl:col-span-8 min-w-0 space-y-12"
          >
            {KIT_RULE_SECTIONS.map((section) => (
              <article
                key={section.slug}
                id={section.slug}
                aria-labelledby={`kit-heading-${section.slug}`}
                className="scroll-mt-28 border-t border-white/[0.10] pt-12 first:border-t-0 first:pt-0"
              >
                <div className="flex items-end gap-5 border-b border-white/[0.10] pb-6">
                  <span className="block font-['Anton',sans-serif] text-[4rem] sm:text-[5rem] leading-[0.84] tracking-[-0.02em] text-[#FFFFFF] tabular-nums select-none">
                    {section.number}
                  </span>

                  <div className="pb-1">
                    <div className="font-mono-tech text-[11px] uppercase tracking-[0.18em] text-[#A855F7] mb-1.5">
                      Section {section.number}
                    </div>
                    <h2
                      id={`kit-heading-${section.slug}`}
                      className="font-display text-2xl sm:text-3xl font-bold tracking-[-0.025em] text-[#FFFFFF]"
                    >
                      {section.title}
                    </h2>
                  </div>
                </div>

                {section.rules && section.rules.length > 0 && (
                  <ol className="mt-6 space-y-4 max-w-[66ch]">
                    {section.rules.map((ruleText, idx) => (
                      <li
                        key={ruleText}
                        className="flex items-start gap-4 border-b border-white/[0.05] pb-4 last:border-b-0 last:pb-0"
                      >
                        <span className="font-mono-tech text-[11px] tabular-nums text-[#726E7C] pt-1.5 shrink-0 select-none">
                          {section.number}.{String(idx + 1).padStart(2, '0')}
                        </span>
                        <p className="rivalz-rules-copy text-[15px] md:text-base leading-[1.72] text-[#C8C4D0]">
                          {ruleText}
                        </p>
                      </li>
                    ))}
                  </ol>
                )}

                {section.groups && section.groups.length > 0 && (
                  <div className="mt-6 space-y-7 max-w-[66ch]">
                    {section.groups.map((group) => (
                      <div key={group.heading}>
                        <h3 className="font-mono-tech text-[11px] uppercase tracking-[0.18em] text-[#A855F7] border-b border-white/[0.08] pb-2 mb-3">
                          {group.heading}
                        </h3>
                        <ul className="space-y-3">
                          {group.items.map((item) => (
                            <li
                              key={item}
                              className="flex items-start gap-3 border-b border-white/[0.04] pb-3 last:border-b-0 last:pb-0"
                            >
                              <span
                                className="text-[#8429E8] select-none pt-0.5"
                                aria-hidden="true"
                              >
                                —
                              </span>
                              <span className="rivalz-rules-copy text-[15px] md:text-base leading-[1.72] text-[#C8C4D0]">
                                {item}
                              </span>
                            </li>
                          ))}
                        </ul>
                      </div>
                    ))}
                  </div>
                )}

                {section.inventoryImage && (
                  <div className="mt-6">
                    <img
                      src={section.inventoryImage.src}
                      alt={section.inventoryImage.alt}
                      width={section.inventoryImage.width}
                      height={section.inventoryImage.height}
                      className="block w-[350px] max-w-full h-auto pixel-art border border-white/[0.12]"
                    />
                  </div>
                )}
              </article>
            ))}
          </section>
        </div>
      </main>
    </div>
  );
};
