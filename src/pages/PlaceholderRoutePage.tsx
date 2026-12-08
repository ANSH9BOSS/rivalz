import React, { useEffect, useState } from 'react';
import { ArrowLeft, Check, Copy } from 'lucide-react';
import { BRAND_CONFIG } from '../config/brand';
import { useCopyServerIp } from '../hooks/useCopyServerIp';
import { minecraftAssetEngine } from '../engine/minecraft/MinecraftAssetRegistry';
import { rivalzService } from '../services/rivalzService';
import type { ServiceConnectionStatus } from '../types/services';
import { DiscordInviteDialog } from '../components/navigation/DiscordInviteDialog';
import { EditorialReveal } from '../components/typography/EditorialText';
import { Button } from '../components/ui/Button';
import { ArrowDiagonalIcon } from '../components/ui/Icons';

interface PlaceholderRoutePageProps {
  title: string;
  eyebrow: string;
  summary: string;
  integrationTarget: 'minecraft' | 'discord' | 'static-pending';
  showDiscordAction?: boolean;
  minecraftAssetId?: string;
}

export const PlaceholderRoutePage: React.FC<PlaceholderRoutePageProps> = ({
  title,
  eyebrow,
  summary,
  integrationTarget,
  showDiscordAction = false,
  minecraftAssetId,
}) => {
  const { serverAddress, copied, copyIp } = useCopyServerIp();
  const [status, setStatus] = useState<ServiceConnectionStatus>('loading');
  const [message, setMessage] = useState<string>('Checking service connection...');
  const [discordOpen, setDiscordOpen] = useState(false);

  useEffect(() => {
    let active = true;
    const check = async () => {
      if (integrationTarget === 'minecraft') {
        const res = await rivalzService.getServerStatus();
        if (active) {
          setStatus(res.status);
          setMessage(res.message);
        }
      } else if (integrationTarget === 'discord') {
        const res = await rivalzService.getDiscordInfo();
        if (active) {
          setStatus(res.status);
          setMessage(res.message);
        }
      } else {
        if (active) {
          setStatus('not_connected');
          setMessage(
            `Official ${title.toLowerCase()} records have not been published by ${BRAND_CONFIG.name} yet.`,
          );
        }
      }
    };
    void check();
    return () => {
      active = false;
    };
  }, [integrationTarget, title]);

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

      <div className="max-w-4xl space-y-5 pb-14 border-b border-white/[0.08]">
        <div className="flex items-center gap-3">
          {minecraftAssetId && (
            <div className="flex h-9 w-9 items-center justify-center border border-white/[0.12] bg-[#0B0A10]">
              <img
                src={minecraftAssetEngine.getSpriteUrl(minecraftAssetId)}
                alt={title}
                width={16}
                height={16}
                className="pixel-art h-5 w-5 select-none"
              />
            </div>
          )}
          <p className="text-sm font-medium text-[#8429E8]">{eyebrow}</p>
        </div>
        <EditorialReveal personality="luxury">
          <h1 className="font-display text-[clamp(2.5rem,5.5vw,4.5rem)] font-bold tracking-[-0.025em] leading-[0.98] text-[#F4F2F7]">
            {title}
          </h1>
        </EditorialReveal>
        <p className="max-w-[56ch] text-base md:text-lg leading-relaxed text-[#A4A0AC]">
          {summary}
        </p>
      </div>

      <div className="pt-12 grid grid-cols-1 md:grid-cols-12 gap-10 items-start">
        <div className="md:col-span-7 space-y-2.5">
          <p className="text-xs text-[#726E7C]">Service State</p>
          <p className="font-display text-2xl font-bold text-[#F4F2F7]">
            {status === 'loading' ? 'Checking...' : 'Not Connected'}
          </p>
          <p className="max-w-[52ch] text-sm leading-relaxed text-[#A4A0AC]">
            {message}
          </p>
        </div>

        <div className="md:col-span-5 flex flex-wrap items-center md:justify-end gap-4">
          {showDiscordAction &&
            (BRAND_CONFIG.discordInviteUrl ? (
              <Button
                variant="primary"
                href={BRAND_CONFIG.discordInviteUrl}
                external
              >
                <span>Join Discord</span>
                <ArrowDiagonalIcon size={14} />
              </Button>
            ) : (
              <Button variant="primary" onClick={() => setDiscordOpen(true)}>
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
        </div>
      </div>
    </div>
  );
};
