import React, { useState } from 'react';
import { ArrowLeft, Check, Copy } from 'lucide-react';
import { BRAND_CONFIG } from '../config/brand';
import { useCopyServerIp } from '../hooks/useCopyServerIp';
import { minecraftAssetEngine } from '../engine/minecraft/MinecraftAssetRegistry';
import { DiscordInviteDialog } from '../components/navigation/DiscordInviteDialog';
import {
  CharacterReveal,
  EditorialReveal,
} from '../components/typography/EditorialText';
import { Button } from '../components/ui/Button';
import { ArrowDiagonalIcon, DiscordIcon } from '../components/ui/Icons';

export interface StaticRouteFact {
  label: string;
  value: string;
}

interface PlaceholderRoutePageProps {
  title: string;
  eyebrow: string;
  summary: string;
  facts?: ReadonlyArray<StaticRouteFact>;
  showDiscordAction?: boolean;
  minecraftAssetId?: string;
}

export const PlaceholderRoutePage: React.FC<PlaceholderRoutePageProps> = ({
  title,
  eyebrow,
  summary,
  facts = [],
  showDiscordAction = false,
  minecraftAssetId,
}) => {
  const { serverAddress, copied, copyIp } = useCopyServerIp();
  const [discordOpen, setDiscordOpen] = useState(false);

  return (
    <div className="mx-auto max-w-[1360px] px-5 pt-28 pb-24 md:px-10 md:pt-36 md:pb-32">
      <DiscordInviteDialog
        open={discordOpen}
        onClose={() => setDiscordOpen(false)}
      />

      <div className="mb-12">
        <Button variant="textLink" to="/">
          <ArrowLeft size={14} />
          <span>Home</span>
        </Button>
      </div>

      <div className="max-w-4xl space-y-5 pb-12 border-b border-white/[0.07]">
        <div className="flex items-center gap-3">
          {minecraftAssetId && (
            <div className="flex h-9 w-9 items-center justify-center border border-white/[0.10] bg-[#0B0A10]">
              <img
                src={minecraftAssetEngine.getSpriteUrl(minecraftAssetId)}
                alt={title}
                width={16}
                height={16}
                className="pixel-art h-5 w-5 select-none"
              />
            </div>
          )}
          <EditorialReveal personality="experimental" fragmentOnExit>
            <p className="font-mono-tech text-xs uppercase tracking-[0.16em] text-[#A855F7]">
              {eyebrow}
            </p>
          </EditorialReveal>
        </div>
        <CharacterReveal
          text={title}
          as="h1"
          personality="luxury"
          splitBy="word"
          staggerSec={0.035}
          className="font-minecraft text-[clamp(2.35rem,5vw,4.15rem)] font-bold tracking-[-0.01em] leading-[1.02] text-[#F5F3F8]"
          fragmentOnExit
        />
        <p className="rivalz-rules-copy max-w-[56ch] text-base md:text-lg leading-relaxed text-[#A4A0AC]">
          {summary}
        </p>
      </div>

      <div className="pt-12 grid grid-cols-1 md:grid-cols-12 gap-10 items-start">
        <div className="md:col-span-7">
          {facts.length > 0 && (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-8">
              {facts.map((fact) => (
                <div
                  key={fact.label}
                  className="border-t border-white/[0.08] pt-4"
                >
                  <p className="text-xs font-medium text-[#726E7C]">
                    {fact.label}
                  </p>
                  <p className="rivalz-prose mt-1.5 text-sm text-[#F4F2F7]">{fact.value}</p>
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="md:col-span-5 flex flex-wrap items-center md:justify-end gap-4">
          {showDiscordAction &&
            (BRAND_CONFIG.discordInviteUrl ? (
              <Button
                variant="primary"
                href={BRAND_CONFIG.discordInviteUrl}
                external
              >
                <DiscordIcon size={15} />
                <span>Join Discord</span>
                <ArrowDiagonalIcon size={14} />
              </Button>
            ) : (
              <Button variant="primary" onClick={() => setDiscordOpen(true)}>
                <DiscordIcon size={15} />
                <span>Join Discord</span>
                <ArrowDiagonalIcon size={14} />
              </Button>
            ))}

          <Button
            variant="outlined"
            onClick={() => void copyIp()}
            cursor="copy"
          >
            {copied ? <Check size={14} /> : <Copy size={14} />}
            <span>{copied ? 'Copied IP' : serverAddress}</span>
          </Button>

          <Button variant="textLink" to="/concepts">
            <span>Concepts</span>
            <ArrowDiagonalIcon size={14} />
          </Button>
        </div>
      </div>
    </div>
  );
};
