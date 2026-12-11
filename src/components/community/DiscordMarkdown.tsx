import React, { useState } from 'react';
import { sanitizeDisplayText, sanitizeSafeExternalUrl } from '../../utils/security';

const SpoilerChip: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [revealed, setRevealed] = useState(false);
  return (
    <button
      type="button"
      onClick={() => setRevealed((v) => !v)}
      aria-label={revealed ? 'Hide spoiler' : 'Reveal spoiler'}
      className={`inline rounded px-1.5 py-0.5 text-left transition-colors ${
        revealed
          ? 'bg-white/[0.1] text-[#F4F2F7]'
          : 'bg-[#201D29] text-transparent hover:bg-[#2A2636] select-none'
      }`}
    >
      <span className={revealed ? '' : 'opacity-0'}>{children}</span>
    </button>
  );
};

function formatDiscordUnixTimestamp(unixSec: number, style: string): string {
  const date = new Date(unixSec * 1000);
  if (Number.isNaN(date.getTime())) return 'Invalid time';
  switch (style) {
    case 't':
      return date.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
    case 'T':
      return date.toLocaleTimeString([], {
        hour: '2-digit',
        minute: '2-digit',
        second: '2-digit',
      });
    case 'd':
      return date.toLocaleDateString([], {
        year: 'numeric',
        month: 'short',
        day: 'numeric',
      });
    case 'D':
      return date.toLocaleDateString([], {
        year: 'numeric',
        month: 'long',
        day: 'numeric',
      });
    case 'f':
      return date.toLocaleString([], {
        dateStyle: 'medium',
        timeStyle: 'short',
      });
    case 'F':
      return date.toLocaleString([], {
        dateStyle: 'full',
        timeStyle: 'short',
      });
    case 'R': {
      const diffSec = Math.round((unixSec * 1000 - Date.now()) / 1000);
      const abs = Math.abs(diffSec);
      const rtf =
        typeof Intl !== 'undefined' && 'RelativeTimeFormat' in Intl
          ? new Intl.RelativeTimeFormat('en', { numeric: 'auto' })
          : null;
      if (rtf) {
        if (abs < 60) return rtf.format(diffSec, 'second');
        if (abs < 3600) return rtf.format(Math.round(diffSec / 60), 'minute');
        if (abs < 86400) return rtf.format(Math.round(diffSec / 3600), 'hour');
        return rtf.format(Math.round(diffSec / 86400), 'day');
      }
      return date.toLocaleString([], { dateStyle: 'medium', timeStyle: 'short' });
    }
    default:
      return date.toLocaleString([], { dateStyle: 'medium', timeStyle: 'short' });
  }
}

const INLINE_TOKEN_RE =
  /(`[^`\n]+`)|(\|\|[^|]+?\|\|)|(\*\*\*[^*\n]+?\*\*\*)|(\*\*[^*\n]+?\*\*)|(__[^_\n]+?__)|(\*[^*\n]+?\*)|(_[^_\n]+?_)|(~~[^~\n]+?~~)|(\[[^\]]+\]\(https?:\/\/[^\s)]+\))|(https?:\/\/[^\s<>]+)|(<a?:([a-zA-Z0-9_]{2,32}):(\d{15,25})>)|(<@!?(\d{15,25})>|<@&(\d{15,25})>|<#(\d{15,25})>|@everyone|@here)|(<t:(-?\d{1,12})(?::([tTdDfFR]))?>)/g;

function renderInlineTokens(text: string, keyPrefix: string): React.ReactNode[] {
  const out: React.ReactNode[] = [];
  let lastIndex = 0;
  let tokenIdx = 0;
  INLINE_TOKEN_RE.lastIndex = 0;

  let match: RegExpExecArray | null;
  while ((match = INLINE_TOKEN_RE.exec(text)) !== null) {
    if (match.index > lastIndex) {
      out.push(text.slice(lastIndex, match.index));
    }
    const raw = match[0];
    const k = `${keyPrefix}-${tokenIdx++}`;

    if (match[1]) {
      out.push(
        <code
          key={k}
          className="border border-white/10 bg-[#12101A] px-1.5 py-0.5 font-mono text-[12px] text-[#E9D5FF]"
        >
          {raw.slice(1, -1)}
        </code>,
      );
    } else if (match[2]) {
      out.push(
        <SpoilerChip key={k}>
          {renderInlineTokens(raw.slice(2, -2), `${k}-sp`)}
        </SpoilerChip>,
      );
    } else if (match[3]) {
      out.push(
        <strong key={k} className="font-bold italic text-white">
          {renderInlineTokens(raw.slice(3, -3), `${k}-bi`)}
        </strong>,
      );
    } else if (match[4]) {
      out.push(
        <strong key={k} className="font-semibold text-white">
          {renderInlineTokens(raw.slice(2, -2), `${k}-b`)}
        </strong>,
      );
    } else if (match[5]) {
      out.push(
        <span key={k} className="underline decoration-white/60 underline-offset-2">
          {renderInlineTokens(raw.slice(2, -2), `${k}-u`)}
        </span>,
      );
    } else if (match[6] || match[7]) {
      out.push(
        <em key={k} className="italic text-[#E4E0EE]">
          {renderInlineTokens(raw.slice(1, -1), `${k}-i`)}
        </em>,
      );
    } else if (match[8]) {
      out.push(
        <del key={k} className="text-[#8E8B98] line-through">
          {renderInlineTokens(raw.slice(2, -2), `${k}-s`)}
        </del>,
      );
    } else if (match[9]) {
      const linkMatch = /^\[([^\]]+)\]\((https?:\/\/[^\s)]+)\)$/.exec(raw);
      const safeUrl = linkMatch ? sanitizeSafeExternalUrl(linkMatch[2]) : null;
      const label = linkMatch ? sanitizeDisplayText(linkMatch[1], raw, 160) : raw;
      if (safeUrl) {
        out.push(
          <a
            key={k}
            href={safeUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="text-[#C084FC] underline decoration-[#A855F7]/40 underline-offset-2 transition-colors hover:text-[#E9D5FF]"
          >
            {label}
          </a>,
        );
      } else {
        out.push(label);
      }
    } else if (match[10]) {
      const safeUrl = sanitizeSafeExternalUrl(raw);
      if (safeUrl) {
        out.push(
          <a
            key={k}
            href={safeUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="break-all text-[#C084FC] underline decoration-[#A855F7]/40 underline-offset-2 transition-colors hover:text-[#E9D5FF]"
          >
            {safeUrl}
          </a>,
        );
      } else {
        out.push(raw);
      }
    } else if (match[11]) {
      const isAnimated = raw.startsWith('<a:');
      const emojiName = match[12] || 'emoji';
      const emojiId = match[13];
      const ext = isAnimated ? 'gif' : 'png';
      const emojiSrc = `https://cdn.discordapp.com/emojis/${emojiId}.${ext}?size=48&quality=lossless`;
      out.push(
        <img
          key={k}
          src={emojiSrc}
          alt={`:${emojiName}:`}
          title={`:${emojiName}:`}
          loading="lazy"
          className="inline-block h-5 w-5 align-text-bottom object-contain"
        />,
      );
    } else if (match[14]) {
      let label = raw;
      if (raw.startsWith('<#')) label = '#channel';
      else if (raw.startsWith('<@&')) label = '@role';
      else if (raw.startsWith('<@')) label = '@member';
      out.push(
        <span
          key={k}
          className="bg-[#8429E8]/20 px-1 py-0.5 font-medium text-[#D8B4FE]"
        >
          {label}
        </span>,
      );
    } else if (match[18]) {
      const unix = Number(match[19]);
      const style = match[20] || 'f';
      const formatted = Number.isFinite(unix)
        ? formatDiscordUnixTimestamp(unix, style)
        : raw;
      out.push(
        <time
          key={k}
          dateTime={
            Number.isFinite(unix) ? new Date(unix * 1000).toISOString() : undefined
          }
          className="border border-white/10 bg-white/[0.05] px-1.5 py-0.5 font-mono text-[12px] text-[#E2DFEB]"
        >
          {formatted}
        </time>,
      );
    } else {
      out.push(raw);
    }

    lastIndex = INLINE_TOKEN_RE.lastIndex;
  }

  if (lastIndex < text.length) {
    out.push(text.slice(lastIndex));
  }

  return out;
}

export const DiscordMarkdown: React.FC<{
  content: string;
  compact?: boolean;
}> = ({ content, compact = false }) => {
  if (!content) return null;

  const lines = content.split(/\r?\n/);
  const blocks: React.ReactNode[] = [];
  let i = 0;

  while (i < lines.length) {
    const line = lines[i];

    // Fenced code blocks
    if (line.trim().startsWith('```')) {
      const lang = sanitizeDisplayText(line.trim().slice(3), '', 24);
      const codeLines: string[] = [];
      i += 1;
      while (i < lines.length && !lines[i].trim().startsWith('```')) {
        codeLines.push(lines[i]);
        i += 1;
      }
      i += 1;
      blocks.push(
        <pre
          key={`cb-${i}`}
          className="my-2 overflow-x-auto border border-white/10 bg-[#050408] p-3 font-mono text-xs leading-relaxed text-[#E4E0EE]"
        >
          {lang && (
            <div className="mb-1.5 border-b border-white/[0.06] pb-1 text-[10px] uppercase tracking-[0.16em] text-[#726E7C]">
              {lang}
            </div>
          )}
          <code>{codeLines.join('\n')}</code>
        </pre>,
      );
      continue;
    }

    // Blockquote lines (> ...)
    if (line.startsWith('> ') || line === '>') {
      const quoteLines: string[] = [];
      while (i < lines.length && (lines[i].startsWith('> ') || lines[i] === '>')) {
        quoteLines.push(lines[i].replace(/^>\s?/, ''));
        i += 1;
      }
      blocks.push(
        <blockquote
          key={`bq-${i}`}
          className="my-1.5 border-l-2 border-[#8429E8]/70 pl-3 text-[#C8C4D4]"
        >
          {quoteLines.map((ql, idx) => (
            <p key={idx} className="leading-relaxed">
              {ql ? renderInlineTokens(ql, `bq-${i}-${idx}`) : '\u00A0'}
            </p>
          ))}
        </blockquote>,
      );
      continue;
    }

    // Headings
    const headingMatch = /^(#{1,3})\s+(.+)$/.exec(line);
    if (headingMatch && !compact) {
      const level = headingMatch[1].length;
      const body = headingMatch[2];
      blocks.push(
        <div
          key={`h-${i}`}
          className={`mt-2 mb-1 font-display font-bold tracking-tight text-white ${
            level === 1 ? 'text-lg sm:text-xl' : level === 2 ? 'text-base sm:text-lg' : 'text-sm sm:text-base'
          }`}
        >
          {renderInlineTokens(body, `h-${i}`)}
        </div>,
      );
      i += 1;
      continue;
    }

    // Bullet list
    if (/^[-*•]\s+/.test(line)) {
      const listItems: string[] = [];
      while (i < lines.length && /^[-*•]\s+/.test(lines[i])) {
        listItems.push(lines[i].replace(/^[-*•]\s+/, ''));
        i += 1;
      }
      blocks.push(
        <ul key={`ul-${i}`} className="my-1.5 list-disc space-y-1 pl-5 text-[#E5E2EE]">
          {listItems.map((item, idx) => (
            <li key={idx} className="leading-relaxed">
              {renderInlineTokens(item, `ul-${i}-${idx}`)}
            </li>
          ))}
        </ul>,
      );
      continue;
    }

    if (line.trim() === '') {
      blocks.push(<div key={`sp-${i}`} className="h-2" />);
      i += 1;
      continue;
    }

    blocks.push(
      <p key={`p-${i}`} className="break-words leading-relaxed text-[#E5E2EE]">
        {renderInlineTokens(line, `p-${i}`)}
      </p>,
    );
    i += 1;
  }

  return <div className="space-y-1 text-sm">{blocks}</div>;
};
