import React from 'react';
import { ConceptLogoShowcase } from '../components/concepts/ConceptLogoShowcase';
import {
  CharacterReveal,
  EditorialReveal,
} from '../components/typography/EditorialText';

export const ConceptsPage: React.FC = () => {
  return (
    <div className="mx-auto max-w-[1360px] px-5 pt-28 pb-24 md:px-10 md:pt-36 md:pb-32">
      <div className="max-w-3xl pb-10 border-b border-white/[0.06] mb-12">
        <EditorialReveal personality="experimental" fragmentOnExit>
          <p className="font-mono-tech text-xs uppercase tracking-[0.16em] text-[#A855F7] mb-3">
            Rivalz SMP Directions
          </p>
        </EditorialReveal>
        <CharacterReveal
          text="SMP Concepts"
          as="h1"
          personality="luxury"
          splitBy="word"
          staggerSec={0.04}
          className="font-minecraft text-[clamp(2.5rem,5.2vw,4.25rem)] font-bold tracking-[-0.01em] leading-[1.02] text-[#F5F3F8]"
          fragmentOnExit
        />
        <p className="mt-4 max-w-[52ch] text-base leading-relaxed text-[#A4A0AC]">
          Three distinct visual and competitive identities prepared for Rivalz
          SMP.
        </p>
      </div>

      <ConceptLogoShowcase />
    </div>
  );
};
