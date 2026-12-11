/**
 * Security & Display Sanitization Utilities for Public Read-Only Client.
 * Never renders untrusted HTML or unsafe URL schemes.
 */

const ALLOWED_TEXTURE_HOSTS = new Set([
  'textures.minecraft.net',
  'crafatar.com',
  'minotar.net',
  'mc-heads.net',
  'api.rivalzsmp.fun',
  'cdn.rivalzsmp.fun',
]);

function isLocalHostname(hostname: string): boolean {
  return (
    hostname === 'localhost' ||
    hostname === '127.0.0.1' ||
    hostname === '[::1]'
  );
}

export function sanitizeDisplayText(
  raw: unknown,
  fallback = 'Unknown',
  maxLen = 64,
): string {
  if (typeof raw !== 'string') return fallback;
  // Strip control chars, angle brackets, and collapse whitespace
  const cleaned = raw
    .replace(/[\u0000-\u001F\u007F<>]/g, '')
    .replace(/\s+/g, ' ')
    .trim();
  if (!cleaned) return fallback;
  return cleaned.length > maxLen ? cleaned.slice(0, maxLen) : cleaned;
}

export function sanitizeIdentifier(raw: unknown): string {
  if (typeof raw !== 'string') return '';
  return raw.replace(/[^a-zA-Z0-9_.-]/g, '').slice(0, 64);
}

export function sanitizeCompareMode(raw: unknown): 'players' | 'teams' {
  return raw === 'teams' ? 'teams' : 'players';
}

export function clampPagination(
  limit: number,
  offset: number,
  maxLimit = 100,
  defaultLimit = 50,
): { limit: number; offset: number } {
  const safeLimit = Number.isFinite(limit)
    ? Math.max(1, Math.min(maxLimit, Math.floor(limit)))
    : defaultLimit;
  const safeOffset = Number.isFinite(offset)
    ? Math.max(0, Math.min(50_000, Math.floor(offset)))
    : 0;
  return { limit: safeLimit, offset: safeOffset };
}

export function sanitizeSafeAssetUrl(
  raw: unknown,
  extraAllowedOrigin?: string | null,
): string | null {
  if (typeof raw !== 'string') return null;
  const trimmed = raw.trim();
  if (!trimmed) return null;

  // Allow safe internal relative asset paths
  if (trimmed.startsWith('/') && !trimmed.startsWith('//')) {
    if (trimmed.includes('..') || trimmed.includes('\\')) return null;
    return trimmed;
  }

  // Block javascript:, data:text/html, vbscript:, etc.
  try {
    const parsed = new URL(trimmed);
    const localHost = isLocalHostname(parsed.hostname);
    if (parsed.protocol !== 'https:' && !(localHost && parsed.protocol === 'http:')) {
      if (parsed.hostname === 'textures.minecraft.net' && parsed.protocol === 'http:') {
        parsed.protocol = 'https:';
      } else {
        return null;
      }
    }
    if (extraAllowedOrigin) {
      try {
        const apiUrl = new URL(extraAllowedOrigin);
        if (parsed.hostname === apiUrl.hostname) {
          if (!localHost && parsed.protocol !== 'https:') return null;
          return parsed.toString();
        }
      } catch {
        // ignore invalid origin
      }
    }
    if (ALLOWED_TEXTURE_HOSTS.has(parsed.hostname)) {
      return parsed.toString();
    }
    if (typeof window !== 'undefined' && parsed.origin === window.location.origin) {
      return parsed.toString();
    }
    return null;
  } catch {
    return null;
  }
}

export function sanitizeSafeExternalUrl(raw: unknown): string | null {
  if (typeof raw !== 'string') return null;
  const trimmed = raw.trim();
  if (!trimmed) return null;
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== 'https:') return null;
    return parsed.toString();
  } catch {
    return null;
  }
}

const ALLOWED_DISCORD_MEDIA_HOSTS = new Set([
  'cdn.discordapp.com',
  'media.discordapp.net',
  'images-ext-1.discordapp.net',
  'images-ext-2.discordapp.net',
  'cdn.discord.com',
  'api.rivalzsmp.fun',
  'cdn.rivalzsmp.fun',
  'rivalzsmp.fun',
  'www.rivalzsmp.fun',
  'textures.minecraft.net',
  'crafatar.com',
  'minotar.net',
  'mc-heads.net',
]);

export function sanitizeSafeMediaUrl(
  raw: unknown,
  extraAllowedOrigin?: string | null,
): string | null {
  if (typeof raw !== 'string') return null;
  const trimmed = raw.trim();
  if (!trimmed) return null;

  if (trimmed.startsWith('/') && !trimmed.startsWith('//')) {
    if (trimmed.includes('..') || trimmed.includes('\\')) return null;
    return trimmed;
  }

  try {
    const parsed = new URL(trimmed);
    const localHost = isLocalHostname(parsed.hostname);
    if (parsed.protocol !== 'https:' && !(localHost && parsed.protocol === 'http:')) {
      return null;
    }
    if (ALLOWED_DISCORD_MEDIA_HOSTS.has(parsed.hostname)) {
      return parsed.toString();
    }
    if (extraAllowedOrigin) {
      try {
        const apiUrl = new URL(extraAllowedOrigin);
        if (parsed.hostname === apiUrl.hostname) {
          return parsed.toString();
        }
      } catch {
        // ignore invalid origin
      }
    }
    if (typeof window !== 'undefined' && parsed.origin === window.location.origin) {
      return parsed.toString();
    }
    return null;
  } catch {
    return null;
  }
}

export function sanitizeDiscordSnowflake(raw: unknown): string {
  if (typeof raw !== 'string') return '';
  const cleaned = raw.trim();
  return /^\d{15,25}$/.test(cleaned) ? cleaned : '';
}

export function sanitizeRichBodyText(
  raw: unknown,
  fallback = '',
  maxLen = 4000,
): string {
  if (typeof raw !== 'string') return fallback;
  // Preserve newlines while stripping unsafe ASCII control chars
  const cleaned = raw
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, '')
    .trim();
  if (!cleaned) return fallback;
  return cleaned.length > maxLen ? cleaned.slice(0, maxLen) : cleaned;
}

export function stripMinecraftFormatting(raw: unknown, maxLen = 48): string {
  if (typeof raw !== 'string') return '';
  return raw
    .replace(/[&§][0-9a-fk-orA-FK-OR]/g, '')
    .replace(/[\uE000-\uF8FF]/g, '')
    .replace(/[\u0000-\u001F\u007F<>]/g, '')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, maxLen);
}

export function formatDisplayStatKey(rawKey: string): string {
  const parts = rawKey.split(/[/:]/).filter(Boolean);
  const tail = parts[parts.length - 1] || rawKey;
  return tail
    .replace(/^minecraft:/, '')
    .split('_')
    .filter(Boolean)
    .map((word) => word.charAt(0).toUpperCase() + word.slice(1))
    .join(' ');
}

export function formatNullableNumber(
  value: number | null | undefined,
  decimals = 0,
): string {
  if (value === null || value === undefined || !Number.isFinite(value)) {
    return '—';
  }
  return decimals > 0
    ? value.toFixed(decimals)
    : Math.round(value).toLocaleString('en-US');
}

export function formatPlaytimeSeconds(seconds: number | null | undefined): string {
  if (seconds === null || seconds === undefined || !Number.isFinite(seconds)) {
    return '—';
  }
  const safe = Math.max(0, Math.floor(seconds));
  const hours = Math.floor(safe / 3600);
  const mins = Math.floor((safe % 3600) / 60);
  const secs = safe % 60;
  if (hours >= 1) {
    return `${hours.toLocaleString('en-US')}h ${mins}m`;
  }
  if (mins >= 1) {
    return `${mins}m ${secs}s`;
  }
  return `${secs}s`;
}

export function formatUptimeMs(ms: number | null | undefined): string {
  if (ms === null || ms === undefined || !Number.isFinite(ms) || ms < 0) {
    return '—';
  }
  const totalMinutes = Math.floor(ms / 60000);
  const days = Math.floor(totalMinutes / 1440);
  const hours = Math.floor((totalMinutes % 1440) / 60);
  const minutes = totalMinutes % 60;
  if (days > 0) return `${days}d ${hours}h ${minutes}m`;
  if (hours > 0) return `${hours}h ${minutes}m`;
  return `${minutes}m`;
}

export function formatDistanceCm(cm: number | null | undefined): string {
  if (cm === null || cm === undefined || !Number.isFinite(cm)) {
    return '—';
  }
  const meters = cm / 100;
  if (meters >= 1000) {
    return `${(meters / 1000).toFixed(2)} km`;
  }
  return `${Math.round(meters).toLocaleString('en-US')} m`;
}

export function formatIsoDateShort(iso: string | null | undefined): string {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '—';
  return d.toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  });
}

export function formatIsoDateTime(iso: string | null | undefined): string {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '—';
  return d.toLocaleString('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}
