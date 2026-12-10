import React from 'react';

interface HighlightedRuleTextProps {
  text: string;
  query: string;
  className?: string;
}

function escapeRegExp(str: string): string {
  return str.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

export const HighlightedRuleText: React.FC<HighlightedRuleTextProps> = ({
  text,
  query,
  className = '',
}) => {
  const trimmed = query.trim();
  if (!trimmed) {
    return <span className={className}>{text}</span>;
  }

  const tokens = Array.from(
    new Set(
      trimmed
        .split(/\s+/)
        .map((t) => t.trim())
        .filter((t) => t.length >= 2 || /^\d+$/.test(t)),
    ),
  );

  if (tokens.length === 0) {
    return <span className={className}>{text}</span>;
  }

  const pattern = new RegExp(`(${tokens.map(escapeRegExp).join('|')})`, 'gi');
  const parts = text.split(pattern);

  return (
    <span className={className}>
      {parts.map((part, idx) => {
        const isMatch = tokens.some(
          (tok) => part.toLowerCase() === tok.toLowerCase(),
        );
        if (!isMatch) {
          return <React.Fragment key={idx}>{part}</React.Fragment>;
        }
        return (
          <mark
            key={idx}
            className="bg-[#8429E8]/35 text-[#FFFFFF] px-0.5 rounded-[2px] border-b border-[#A855F7]/70"
          >
            {part}
          </mark>
        );
      })}
    </span>
  );
};
