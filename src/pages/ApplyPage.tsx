import React, { useState } from 'react';
import { ArrowLeft, Check, Copy } from 'lucide-react';
import { BRAND_CONFIG } from '../config/brand';
import { useCopyServerIp } from '../hooks/useCopyServerIp';
import { DiscordInviteDialog } from '../components/navigation/DiscordInviteDialog';
import { EditorialReveal } from '../components/typography/EditorialText';
import { Button } from '../components/ui/Button';
import { ArrowDiagonalIcon } from '../components/ui/Icons';

export const ApplyPage: React.FC = () => {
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

      <div className="max-w-3xl space-y-6 pb-14 border-b border-white/[0.08]">
        <p className="text-sm font-medium text-[#8429E8]">
          Semi-Private Membership
        </p>
        <EditorialReveal personality="luxury">
          <h1 className="font-display text-[clamp(2.5rem,5.5vw,4.5rem)] font-bold tracking-[-0.025em] leading-[0.98] text-[#F4F2F7]">
            Apply to Join Rivalz SMP
          </h1>
        </EditorialReveal>
        <p className="max-w-[54ch] text-base md:text-lg leading-relaxed text-[#A4A0AC]">
          {BRAND_CONFIG.name} operates as an independent semi-private Minecraft
          SMP focused on survival, competition, and community. Membership is
          reviewed directly by the server administration.
        </p>
      </div>

      <div className="pt-12 grid grid-cols-1 lg:grid-cols-12 gap-12 items-start">
        <div className="lg:col-span-7 space-y-8">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-8 border-b border-white/[0.08] pb-8">
            <div>
              <p className="text-xs font-medium text-[#726E7C]">Format</p>
              <p className="mt-1.5 text-sm text-[#F4F2F7]">
                Semi-private survival &amp; competition
              </p>
            </div>
            <div>
              <p className="text-xs font-medium text-[#726E7C]">Team Limit</p>
              <p className="mt-1.5 text-sm text-[#F4F2F7] tabular-nums">
                {BRAND_CONFIG.teamLimit} players maximum
              </p>
            </div>
            <div>
              <p className="text-xs font-medium text-[#726E7C]">Maces</p>
              <p className="mt-1.5 text-sm text-[#F4F2F7]">
                Unlimited under approved kit rules
              </p>
            </div>
            <div>
              <p className="text-xs font-medium text-[#726E7C]">Server Address</p>
              <p className="mt-1.5 font-mono-tech text-sm text-[#F4F2F7]">
                {serverAddress}
              </p>
            </div>
          </div>

          <p className="text-sm leading-relaxed text-[#A4A0AC] max-w-[56ch]">
            Joining the Discord community does not automatically grant access to
            the Minecraft server. Official application instructions and review
            decisions are handled through the Rivalz SMP Discord portal once
            configured by the team.
          </p>
        </div>

        <div className="lg:col-span-5 flex flex-wrap items-center gap-4 lg:justify-end">
          {BRAND_CONFIG.discordInviteUrl ? (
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
          )}

          <Button variant="outlined" onClick={() => void copyIp()} cursor="copy">
            {copied ? <Check size={14} /> : <Copy size={14} />}
            <span>{copied ? 'Copied IP' : serverAddress}</span>
          </Button>
        </div>
      </div>
    </div>
  );
};
