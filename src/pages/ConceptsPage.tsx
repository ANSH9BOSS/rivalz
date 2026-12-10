import React from 'react';
import { ConceptLogoShowcase } from '../components/concepts/ConceptLogoShowcase';
import {
  CharacterReveal,
  EditorialReveal,
} from '../components/typography/EditorialText';

export const ConceptsPage: React.FC = () => {
  return (
    <div className="mx-auto max-w-[1360px] px-5 pt-28 pb-24 md:px-10 md:pt-36 md:pb-32">
      <div className="max-w-3xl pb-12 border-b border-white/[0.08] mb-12">
        <EditorialReveal personality="experimental" fragmentOnExit>
          <p className="text-sm font-medium text-[#8429E8] mb-3">
            Rivalz SMP Directions
          </p>
        </EditorialReveal>
        <CharacterReveal
          text="SMP Concepts"
          as="h1"
          personality="luxury"
          splitBy="char"
          staggerSec={0.02}
          className="font-display text-[clamp(2.5rem,5.5vw,4.5rem)] font-bold tracking-[-0.025em] leading-[0.98] text-[#F4F2F7]"
          fragmentOnExit
        />
        <p className="mt-5 max-w-[52ch] text-base leading-relaxed text-[#A4A0AC]">
          Three distinct visual and competitive identities prepared for Rivalz
          SMP.
        </p>
      </div>

      <ConceptLogoShowcase />
    </div>
  );
};
