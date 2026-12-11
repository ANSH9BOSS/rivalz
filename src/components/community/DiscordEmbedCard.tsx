import React, { useState } from 'react';
import { ExternalLink, ImageOff } from 'lucide-react';
import type { DiscordEmbed } from '../../types/rivalzCore';
import { formatIsoDateTime } from '../../utils/security';
import { DiscordMarkdown } from './DiscordMarkdown';

interface DiscordEmbedCardProps {
  embed: DiscordEmbed;
  onInspectImage?: (url: string, label: string) => void;
}

export const DiscordEmbedCard: React.FC<DiscordEmbedCardProps> = ({
  embed,
  onInspectImage,
}) => {
  const [imageFailed, setImageFailed] = useState(false);
  const [thumbFailed, setThumbFailed] = useState(false);

  const borderColor = embed.colorHex || '#8429E8';

  return (
    <div
      className="mt-2.5 max-w-2xl border border-white/10 bg-[#0A0910] p-4"
      style={{ borderLeft: `3px solid ${borderColor}` }}
    >
      <div className="flex items-start justify-between gap-4">
        <div className="min-w-0 flex-1 space-y-2">
          {embed.authorName && (
            <div className="flex items-center gap-2 text-xs font-semibold text-[#D4D0DE]">
              {embed.authorIconUrl && (
                <img
                  src={embed.authorIconUrl}
                  alt={embed.authorName}
                  className="h-5 w-5 rounded-full object-cover"
                />
              )}
              <span>{embed.authorName}</span>
            </div>
          )}

          {embed.title && (
            <div>
              {embed.url ? (
                <a
                  href={embed.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 font-display text-base font-bold text-white underline decoration-white/25 underline-offset-4 transition-colors hover:text-[#C084FC]"
                >
                  <span>{embed.title}</span>
                  <ExternalLink className="h-3.5 w-3.5 shrink-0" />
                </a>
              ) : (
                <h4 className="font-display text-base font-bold text-white">
                  {embed.title}
                </h4>
              )}
            </div>
          )}

          {embed.description && (
            <div className="text-sm text-[#D7D3E2]">
              <DiscordMarkdown content={embed.description} />
            </div>
          )}

          {embed.fields.length > 0 && (
            <div className="grid grid-cols-1 gap-3 pt-1 sm:grid-cols-2">
              {embed.fields.map((field, idx) => (
                <div
                  key={`${field.name}-${idx}`}
                  className={field.inline ? '' : 'sm:col-span-2'}
                >
                  {field.name && (
                    <div className="font-mono text-[11px] font-semibold uppercase tracking-[0.12em] text-[#A4A0AC]">
                      {field.name}
                    </div>
                  )}
                  {field.value && (
                    <div className="mt-0.5 text-xs text-[#E4E0EE]">
                      <DiscordMarkdown content={field.value} compact />
                    </div>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>

        {embed.thumbnailUrl && !thumbFailed && (
          <button
            type="button"
            onClick={() =>
              onInspectImage?.(embed.thumbnailUrl!, embed.title || 'Embed Thumbnail')
            }
            className="shrink-0 overflow-hidden border border-white/10 bg-black"
          >
            <img
              src={embed.thumbnailUrl}
              alt={embed.title || 'Embed thumbnail'}
              loading="lazy"
              onError={() => setThumbFailed(true)}
              className="h-20 w-20 object-cover"
            />
          </button>
        )}
      </div>

      {embed.imageUrl && (
        <div className="mt-3">
          {!imageFailed ? (
            <button
              type="button"
              onClick={() =>
                onInspectImage?.(embed.imageUrl!, embed.title || 'Embed Image')
              }
              className="block max-w-full overflow-hidden border border-white/10 bg-black text-left"
            >
              <img
                src={embed.imageUrl}
                alt={embed.title || 'Embed graphic'}
                loading="lazy"
                onError={() => setImageFailed(true)}
                className="max-h-80 w-auto max-w-full object-contain transition-opacity hover:opacity-90"
              />
            </button>
          ) : (
            <div className="inline-flex items-center gap-2 border border-white/10 bg-black/60 px-3 py-2 font-mono text-[11px] text-[#8E8B98]">
              <ImageOff className="h-3.5 w-3.5" />
              <span>Embed image URL expired or unreachable</span>
            </div>
          )}
        </div>
      )}

      {(embed.footerText || embed.timestampIso) && (
        <div className="mt-3 flex flex-wrap items-center gap-2 border-t border-white/[0.06] pt-2 font-mono text-[10px] text-[#726E7C]">
          {embed.footerText && <span>{embed.footerText}</span>}
          {embed.footerText && embed.timestampIso && <span>·</span>}
          {embed.timestampIso && (
            <time dateTime={embed.timestampIso}>
              {formatIsoDateTime(embed.timestampIso)}
            </time>
          )}
        </div>
      )}
    </div>
  );
};
