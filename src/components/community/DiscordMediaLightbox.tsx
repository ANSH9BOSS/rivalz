import React, { useEffect, useState } from 'react';
import { ChevronLeft, ChevronRight, ExternalLink, ImageOff, X } from 'lucide-react';

export interface LightboxMediaItem {
  url: string;
  label: string;
}

interface DiscordMediaLightboxProps {
  items: LightboxMediaItem[];
  initialIndex: number;
  open: boolean;
  onClose: () => void;
}

export const DiscordMediaLightbox: React.FC<DiscordMediaLightboxProps> = ({
  items,
  initialIndex,
  open,
  onClose,
}) => {
  const [index, setIndex] = useState(initialIndex);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    setIndex(initialIndex);
    setFailed(false);
  }, [initialIndex, open]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
      if (e.key === 'ArrowRight' && items.length > 1) {
        setFailed(false);
        setIndex((i) => (i + 1) % items.length);
      }
      if (e.key === 'ArrowLeft' && items.length > 1) {
        setFailed(false);
        setIndex((i) => (i - 1 + items.length) % items.length);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, items.length, onClose]);

  if (!open || items.length === 0) return null;
  const active = items[index] || items[0];

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={active.label}
      onClick={onClose}
      className="fixed inset-0 z-[130] flex flex-col items-center justify-center bg-black/90 p-4 sm:p-8"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="flex w-full max-w-5xl flex-col border border-white/15 bg-[#07060A]"
      >
        <div className="flex items-center justify-between gap-4 border-b border-white/10 px-4 py-3">
          <div className="min-w-0 truncate font-mono text-xs uppercase tracking-[0.14em] text-[#D4D0DE]">
            {active.label}
            {items.length > 1 ? ` · ${index + 1} / ${items.length}` : ''}
          </div>
          <div className="flex items-center gap-2">
            <a
              href={active.url}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex min-h-[44px] items-center gap-1.5 border border-white/15 px-3 font-mono text-[11px] uppercase tracking-[0.14em] text-[#D4D0DE] transition-colors hover:border-[#8429E8] hover:text-white"
            >
              <span>Open Original</span>
              <ExternalLink className="h-3.5 w-3.5" />
            </a>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close media viewer"
              className="inline-flex min-h-[44px] min-w-[44px] items-center justify-center border border-white/15 text-[#D4D0DE] transition-colors hover:border-white/40 hover:text-white"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        <div className="relative flex min-h-[320px] max-h-[76dvh] items-center justify-center bg-[#030206] p-4">
          {!failed ? (
            <img
              src={active.url}
              alt={active.label}
              onError={() => setFailed(true)}
              className="max-h-[70dvh] max-w-full object-contain"
            />
          ) : (
            <div className="flex flex-col items-center gap-3 py-12 text-center font-mono text-xs text-[#8E8B98]">
              <ImageOff className="h-6 w-6 text-[#726E7C]" />
              <span>Media asset could not be loaded or URL expired.</span>
            </div>
          )}

          {items.length > 1 && (
            <>
              <button
                type="button"
                onClick={() => {
                  setFailed(false);
                  setIndex((i) => (i - 1 + items.length) % items.length);
                }}
                aria-label="Previous image"
                className="absolute left-3 inline-flex h-11 w-11 items-center justify-center border border-white/15 bg-black/80 text-white transition-colors hover:border-[#8429E8]"
              >
                <ChevronLeft className="h-5 w-5" />
              </button>
              <button
                type="button"
                onClick={() => {
                  setFailed(false);
                  setIndex((i) => (i + 1) % items.length);
                }}
                aria-label="Next image"
                className="absolute right-3 inline-flex h-11 w-11 items-center justify-center border border-white/15 bg-black/80 text-white transition-colors hover:border-[#8429E8]"
              >
                <ChevronRight className="h-5 w-5" />
              </button>
            </>
          )}
        </div>
      </div>
    </div>
  );
};
