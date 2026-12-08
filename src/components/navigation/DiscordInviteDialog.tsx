import React, { useEffect } from 'react';
import { X } from 'lucide-react';
import { BRAND_CONFIG } from '../../config/brand';
import { Button } from '../ui/Button';

interface DiscordInviteDialogProps {
  open: boolean;
  onClose: () => void;
}

export const DiscordInviteDialog: React.FC<DiscordInviteDialogProps> = ({
  open,
  onClose,
}) => {
  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-[95] flex items-center justify-center bg-black/80 px-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="discord-config-title"
      onClick={onClose}
    >
      <div
        className="w-full max-w-md bg-[#101010] border border-[#F5F5F5]/15 p-6 md:p-8 text-[#F5F5F5]"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-4 mb-5">
          <div>
            <p className="font-mono-tech text-[11px] uppercase tracking-[0.2em] text-[#C4A5FF] mb-1.5">
              Community Configuration
            </p>
            <h2
              id="discord-config-title"
              className="font-display text-2xl font-bold uppercase tracking-wide"
            >
              Discord Invite Pending
            </h2>
          </div>
          <Button
            variant="icon"
            onClick={onClose}
            aria-label="Close Discord configuration dialog"
          >
            <X size={16} />
          </Button>
        </div>

        <p className="text-sm leading-relaxed text-[#C9C9C9] mb-6">
          No Discord invite URL has been configured yet for {BRAND_CONFIG.name}.
          Set{' '}
          <code className="font-mono-tech text-xs text-[#F5F5F5] bg-[#151515] px-1.5 py-0.5 border border-white/10">
            VITE_DISCORD_INVITE_URL
          </code>{' '}
          in project settings to enable community invitations. Note that
          {BRAND_CONFIG.name} is a semi-private SMP and Discord membership does
          not automatically grant Minecraft server access.
        </p>

        <div className="flex items-center justify-end">
          <Button variant="primary" onClick={onClose}>
            Understood
          </Button>
        </div>
      </div>
    </div>
  );
};
