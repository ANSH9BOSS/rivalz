import React from 'react';
import { Link } from 'react-router-dom';
import { CONCEPT_LIST } from '../design-system/themes/concepts';
import { EditorialReveal } from '../components/typography/EditorialText';
import { ArrowDiagonalIcon } from '../components/ui/Icons';

export const ConceptsPage: React.FC = () => {
  return (
    <div className="mx-auto max-w-[1360px] px-5 pt-28 pb-24 md:px-10 md:pt-36 md:pb-32">
      <div className="max-w-3xl pb-14 border-b border-white/[0.08]">
        <p className="text-sm font-medium text-[#8B32E8] mb-3">
          Rivalz SMP Directions
        </p>
        <EditorialReveal personality="luxury">
          <h1 className="font-display text-[clamp(2.75rem,6vw,5rem)] font-bold tracking-[-0.015em] leading-[0.94] text-[#F5F4F7]">
            SMP Concepts
          </h1>
        </EditorialReveal>
        <p className="mt-5 max-w-[52ch] text-base leading-relaxed text-[#A3A0AA]">
          Three distinct visual and competitive identities prepared for Rivalz
          SMP.
        </p>
      </div>

      <div className="divide-y divide-white/[0.08]">
        {CONCEPT_LIST.map((concept) => (
          <Link
            key={concept.id}
            to={`/concepts/${concept.id}`}
            data-cursor="navigation"
            className="group grid grid-cols-1 lg:grid-cols-12 gap-8 py-12 md:py-14 items-center hover:bg-[#111116]/60 transition-colors rivalz-focus"
          >
            <div className="lg:col-span-2 flex items-center gap-4">
              <span className="font-mono-tech text-xs text-[#76737D] tabular-nums">
                {concept.code}
              </span>
              <span
                className="h-3 w-3"
                style={{ backgroundColor: concept.palette.accent }}
                aria-hidden="true"
              />
            </div>

            <div className="lg:col-span-4">
              <h2 className="font-display text-3xl md:text-4xl font-bold tracking-tight text-[#F5F4F7] group-hover:text-[#8B32E8] transition-colors">
                {concept.name}
              </h2>
            </div>

            <div className="lg:col-span-5">
              <p className="text-sm md:text-base leading-relaxed text-[#A3A0AA]">
                {concept.visualDirection}
              </p>
            </div>

            <div className="lg:col-span-1 flex lg:justify-end">
              <ArrowDiagonalIcon
                size={18}
                className="text-[#76737D] group-hover:text-[#F5F4F7] transition-transform group-hover:translate-x-0.5 group-hover:-translate-y-0.5"
              />
            </div>
          </Link>
        ))}
      </div>
    </div>
  );
};
