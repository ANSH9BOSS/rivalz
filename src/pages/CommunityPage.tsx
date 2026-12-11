import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useParams, useSearchParams } from 'react-router-dom';
import {
  ArrowDown,
  ArrowUpRight,
  Check,
  Copy,
  Download,
  ExternalLink,
  FileText,
  Hash,
  ImageOff,
  Lock,
  Megaphone,
  Menu,
  MessageSquare,
  Pin,
  Radio,
  RefreshCw,
  Search,
  Server,
  ShieldCheck,
  X,
} from 'lucide-react';
import type {
  DiscordAttachment,
  DiscordChannelSummary,
  DiscordMessage,
  DiscordSyncStatus,
} from '../types/rivalzCore';
import { OFFICIAL_RIVALZ_CONFIG } from '../config/officialConfig';
import { BRAND_CONFIG } from '../config/brand';
import { DiscordIcon } from '../components/ui/Icons';
import { rivalzApiClient } from '../services/rivalzApiClient';
import {
  rivalzWsClient,
  type WsConnectionState,
} from '../services/rivalzWsClient';
import { useRouteTransition } from '../engine/transitions/TransitionContext';
import { useCopyServerIp } from '../hooks/useCopyServerIp';
import { setRouteSeo } from '../utils/seo';
import {
  formatIsoDateShort,
  formatIsoDateTime,
  sanitizeDiscordSnowflake,
  sanitizeDisplayText,
} from '../utils/security';
import { DiscordMarkdown } from '../components/community/DiscordMarkdown';
import { DiscordEmbedCard } from '../components/community/DiscordEmbedCard';
import {
  DiscordMediaLightbox,
  type LightboxMediaItem,
} from '../components/community/DiscordMediaLightbox';

const INITIAL_FALLBACK_CHANNEL: DiscordChannelSummary = {
  id: OFFICIAL_RIVALZ_CONFIG.discord.initialAuthorizedChannelId,
  guildId: OFFICIAL_RIVALZ_CONFIG.discord.guildId,
  name: OFFICIAL_RIVALZ_CONFIG.discord.initialChannelSlug,
  topic: 'Official Rivalz SMP server announcements, competitive season schedules, and rule updates.',
  categoryName: 'Rivalz Official',
  type: 'announcement',
  authorized: true,
  readOnly: true,
  pinnedCount: null,
  lastMessageAtIso: null,
  discordUrl: OFFICIAL_RIVALZ_CONFIG.discord.initialChannelUrl,
  description:
    'Authorized read-only public mirror synchronized exclusively from verified Discord channels.',
  publicLinks: [
    { label: 'Official Website', url: OFFICIAL_RIVALZ_CONFIG.websiteUrl },
    {
      label: 'Discord Channel',
      url: OFFICIAL_RIVALZ_CONFIG.discord.initialChannelUrl,
    },
  ],
};

function formatDateDivider(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return 'Archive';
  const today = new Date();
  const yest = new Date();
  yest.setDate(today.getDate() - 1);
  const sameDay = (a: Date, b: Date) =>
    a.getFullYear() === b.getFullYear() &&
    a.getMonth() === b.getMonth() &&
    a.getDate() === b.getDate();
  if (sameDay(date, today)) return 'Today';
  if (sameDay(date, yest)) return 'Yesterday';
  return date.toLocaleDateString('en-US', {
    weekday: 'short',
    month: 'long',
    day: 'numeric',
    year: 'numeric',
  });
}

function formatMessageTime(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '—';
  return date.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
}

function formatBytes(bytes: number | null): string {
  if (bytes === null || !Number.isFinite(bytes) || bytes <= 0) return '';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

const AttachmentView: React.FC<{
  att: DiscordAttachment;
  onInspectImage: (url: string, label: string) => void;
}> = ({ att, onInspectImage }) => {
  const [imgFailed, setImgFailed] = useState(false);
  const src = att.url || att.proxyUrl;
  if (!src) return null;

  if (att.isImage) {
    if (imgFailed) {
      return (
        <div className="inline-flex items-center gap-2 border border-white/10 bg-[#050408] px-3 py-2 font-mono text-[11px] text-[#8E8B98]">
          <ImageOff className="h-3.5 w-3.5" />
          <span>{att.filename} (media expired or unreachable)</span>
        </div>
      );
    }
    return (
      <button
        type="button"
        onClick={() => onInspectImage(src, att.filename)}
        className="block max-w-full overflow-hidden border border-white/10 bg-black text-left transition-colors hover:border-[#8429E8]"
      >
        <img
          src={src}
          alt={att.filename}
          loading="lazy"
          onError={() => setImgFailed(true)}
          className="max-h-80 w-auto max-w-full object-contain"
        />
      </button>
    );
  }

  if (att.isVideo) {
    return (
      <div className="max-w-xl border border-white/10 bg-black">
        <video
          src={src}
          controls
          preload="metadata"
          className="max-h-80 w-full bg-black"
        />
        <div className="flex items-center justify-between gap-2 border-t border-white/10 px-3 py-1.5 font-mono text-[10px] text-[#8E8B98]">
          <span className="truncate">{att.filename}</span>
          {att.sizeBytes && <span>{formatBytes(att.sizeBytes)}</span>}
        </div>
      </div>
    );
  }

  return (
    <a
      href={src}
      target="_blank"
      rel="noopener noreferrer"
      className="inline-flex min-h-[44px] max-w-full items-center gap-3 border border-white/12 bg-[#0A0910] px-3.5 py-2 text-xs text-[#E4E0EE] transition-colors hover:border-[#8429E8] hover:text-white"
    >
      <FileText className="h-4 w-4 shrink-0 text-[#A855F7]" />
      <span className="min-w-0 truncate font-medium">{att.filename}</span>
      {att.sizeBytes && (
        <span className="shrink-0 font-mono text-[10px] text-[#726E7C]">
          {formatBytes(att.sizeBytes)}
        </span>
      )}
      <Download className="h-3.5 w-3.5 shrink-0 text-[#8E8B98]" />
    </a>
  );
};

export const CommunityPage: React.FC = () => {
  const { channelId: routeChannelId } = useParams();
  const [searchParams, setSearchParams] = useSearchParams();
  const { navigateWithTransition } = useRouteTransition();
  const { serverAddress, copied, copyIp } = useCopyServerIp();

  const initialChannelId =
    sanitizeDiscordSnowflake(routeChannelId || searchParams.get('channel')) ||
    OFFICIAL_RIVALZ_CONFIG.discord.initialAuthorizedChannelId;

  const [selectedChannelId, setSelectedChannelId] =
    useState<string>(initialChannelId);
  const [channels, setChannels] = useState<DiscordChannelSummary[]>([
    INITIAL_FALLBACK_CHANNEL,
  ]);
  const [syncStatus, setSyncStatus] = useState<DiscordSyncStatus | null>(null);
  const [messages, setMessages] = useState<DiscordMessage[]>([]);
  const [pinnedMessages, setPinnedMessages] = useState<DiscordMessage[]>([]);
  const [hasMoreBefore, setHasMoreBefore] = useState(false);
  const [oldestCursor, setOldestCursor] = useState<string | null>(null);
  const [syncedAtIso, setSyncedAtIso] = useState<string | null>(null);

  const [loadingFeed, setLoadingFeed] = useState(true);
  const [loadingOlder, setLoadingOlder] = useState(false);
  const [backendAvailable, setBackendAvailable] = useState<boolean>(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const [searchQuery, setSearchQuery] = useState('');
  const [searchResults, setSearchResults] = useState<DiscordMessage[] | null>(
    null,
  );
  const [searching, setSearching] = useState(false);
  const [viewMode, setViewMode] = useState<'feed' | 'pinned'>('feed');
  const [mobilePanel, setMobilePanel] = useState<'feed' | 'pinned' | 'info'>(
    'feed',
  );
  const [mobileChannelsOpen, setMobileChannelsOpen] = useState(false);

  const [wsState, setWsState] = useState<WsConnectionState>('disconnected');
  const [unseenUpdatesCount, setUnseenUpdatesCount] = useState(0);
  const [lightboxOpen, setLightboxOpen] = useState(false);
  const [lightboxIndex, setLightboxIndex] = useState(0);
  const [directLightboxItem, setDirectLightboxItem] =
    useState<LightboxMediaItem | null>(null);

  const feedBottomRef = useRef<HTMLDivElement>(null);
  const feedScrollRef = useRef<HTMLDivElement>(null);
  const isNearBottomRef = useRef(true);

  const activeChannel = useMemo(() => {
    return (
      channels.find((c) => c.id === selectedChannelId) ??
      channels[0] ??
      INITIAL_FALLBACK_CHANNEL
    );
  }, [channels, selectedChannelId]);

  useEffect(() => {
    setRouteSeo({
      title: `Rivalz Social · #${activeChannel.name} — RivalzSmp`,
      description:
        'Verified read-only Rivalz SMP Discord community announcements, channel feed, pins, and competitive updates.',
      canonicalPath: '/community',
    });
  }, [activeChannel.name]);

  const loadChannelData = useCallback(
    async (channelId: string, bypassCache = false, signal?: AbortSignal) => {
      setLoadingFeed(true);
      setErrorMsg(null);
      setUnseenUpdatesCount(0);

      const [statusRes, channelsRes, msgRes, pinsRes] = await Promise.all([
        rivalzApiClient.getDiscordStatus(signal, bypassCache),
        rivalzApiClient.getDiscordChannels(signal, bypassCache),
        rivalzApiClient.getDiscordChannelMessages(
          channelId,
          null,
          50,
          signal,
          bypassCache,
        ),
        rivalzApiClient.getDiscordChannelPins(channelId, signal, bypassCache),
      ]);

      if (signal?.aborted) return;

      if (statusRes.ok && statusRes.data) {
        setSyncStatus(statusRes.data);
      }

      if (channelsRes.ok && channelsRes.data && channelsRes.data.length > 0) {
        setChannels(channelsRes.data);
      }

      if (msgRes.ok && msgRes.data) {
        setBackendAvailable(true);
        const sorted = [...msgRes.data.messages].sort(
          (a, b) => Date.parse(a.createdAtIso) - Date.parse(b.createdAtIso),
        );
        setMessages(sorted);
        setHasMoreBefore(msgRes.data.hasMoreBefore);
        setOldestCursor(msgRes.data.oldestCursor);
        setSyncedAtIso(msgRes.data.syncedAtIso);
        if (msgRes.data.channel) {
          setChannels((prev) => {
            const exists = prev.some((c) => c.id === msgRes.data!.channel!.id);
            return exists
              ? prev.map((c) =>
                  c.id === msgRes.data!.channel!.id ? msgRes.data!.channel! : c,
                )
              : [msgRes.data!.channel!, ...prev];
          });
        }
      } else {
        setBackendAvailable(false);
        setMessages([]);
        setHasMoreBefore(false);
        setOldestCursor(null);
        setErrorMsg(
          msgRes.status === 'not_found'
            ? 'Discord channel mirror endpoints are awaiting deployment on the Antigravity backend.'
            : msgRes.errorMessage ||
                'Unable to reach Rivalz Core Discord synchronization.',
        );
      }

      if (pinsRes.ok && pinsRes.data) {
        setPinnedMessages(pinsRes.data);
      } else {
        setPinnedMessages([]);
      }

      setLoadingFeed(false);
    },
    [],
  );

  useEffect(() => {
    const ctrl = new AbortController();
    void loadChannelData(selectedChannelId, false, ctrl.signal);
    return () => ctrl.abort();
  }, [selectedChannelId, loadChannelData]);

  // Real-time WebSocket Discord synchronization
  useEffect(() => {
    const unsubState = rivalzWsClient.subscribeState((state) => {
      setWsState(state);
    });

    const unsubEvents = rivalzWsClient.subscribeEvents((ev) => {
      if (ev.type === 'discord_message_created') {
        const msg = ev.payload;
        if (msg.channelId !== selectedChannelId) return;
        rivalzApiClient.invalidateDiscordCaches(msg.channelId);
        setMessages((prev) => {
          if (prev.some((m) => m.id === msg.id)) return prev;
          return [...prev, msg];
        });
        if (msg.pinned) {
          setPinnedMessages((prev) =>
            prev.some((p) => p.id === msg.id) ? prev : [msg, ...prev],
          );
        }
        if (!isNearBottomRef.current) {
          setUnseenUpdatesCount((n) => n + 1);
        }
      } else if (ev.type === 'discord_message_updated') {
        const msg = ev.payload;
        if (msg.channelId !== selectedChannelId) return;
        rivalzApiClient.invalidateDiscordCaches(msg.channelId);
        setMessages((prev) => prev.map((m) => (m.id === msg.id ? msg : m)));
        setPinnedMessages((prev) => {
          if (msg.pinned) {
            return prev.some((p) => p.id === msg.id)
              ? prev.map((p) => (p.id === msg.id ? msg : p))
              : [msg, ...prev];
          }
          return prev.filter((p) => p.id !== msg.id);
        });
      } else if (ev.type === 'discord_message_deleted') {
        const { channelId, messageId } = ev.payload;
        rivalzApiClient.invalidateDiscordCaches(channelId);
        if (channelId === selectedChannelId) {
          setMessages((prev) => prev.filter((m) => m.id !== messageId));
          setPinnedMessages((prev) => prev.filter((p) => p.id !== messageId));
        }
      } else if (ev.type === 'discord_channel_updated') {
        const ch = ev.payload;
        rivalzApiClient.invalidateDiscordCaches(ch.id);
        setChannels((prev) =>
          prev.some((c) => c.id === ch.id)
            ? prev.map((c) => (c.id === ch.id ? ch : c))
            : [...prev, ch],
        );
      } else if (ev.type === 'discord_pins_updated') {
        if (ev.payload.channelId === selectedChannelId) {
          rivalzApiClient.invalidateDiscordCaches(selectedChannelId);
          void rivalzApiClient
            .getDiscordChannelPins(selectedChannelId, undefined, true)
            .then((res) => {
              if (res.ok && res.data) setPinnedMessages(res.data);
            });
        }
      }
    });

    return () => {
      unsubState();
      unsubEvents();
    };
  }, [selectedChannelId]);

  // Debounced channel message search
  useEffect(() => {
    const trimmed = searchQuery.trim();
    if (!trimmed) {
      setSearchResults(null);
      setSearching(false);
      return;
    }

    if (!backendAvailable) {
      setSearchResults([]);
      return;
    }

    const ctrl = new AbortController();
    setSearching(true);
    const timer = window.setTimeout(() => {
      void rivalzApiClient
        .searchDiscordMessages(trimmed, selectedChannelId, 30, ctrl.signal)
        .then((res) => {
          if (ctrl.signal.aborted) return;
          setSearching(false);
          if (res.ok && res.data) {
            setSearchResults(res.data);
          } else {
            const lower = trimmed.toLowerCase();
            setSearchResults(
              messages.filter(
                (m) =>
                  m.content.toLowerCase().includes(lower) ||
                  m.author.displayName.toLowerCase().includes(lower),
              ),
            );
          }
        });
    }, 240);

    return () => {
      window.clearTimeout(timer);
      ctrl.abort();
    };
  }, [searchQuery, selectedChannelId, backendAvailable, messages]);

  const handleSelectChannel = (id: string) => {
    const clean = sanitizeDiscordSnowflake(id);
    if (!clean) return;
    setSelectedChannelId(clean);
    setSearchQuery('');
    setSearchResults(null);
    setViewMode('feed');
    setMobileChannelsOpen(false);
    setSearchParams(
      clean === OFFICIAL_RIVALZ_CONFIG.discord.initialAuthorizedChannelId
        ? {}
        : { channel: clean },
    );
  };

  const handleLoadOlder = async () => {
    if (!hasMoreBefore || !oldestCursor || loadingOlder) return;
    setLoadingOlder(true);
    const res = await rivalzApiClient.getDiscordChannelMessages(
      selectedChannelId,
      oldestCursor,
      50,
      undefined,
      true,
    );
    setLoadingOlder(false);
    if (res.ok && res.data) {
      const olderSorted = [...res.data.messages].sort(
        (a, b) => Date.parse(a.createdAtIso) - Date.parse(b.createdAtIso),
      );
      setMessages((prev) => {
        const seen = new Set(prev.map((m) => m.id));
        const uniqueOlder = olderSorted.filter((m) => !seen.has(m.id));
        return [...uniqueOlder, ...prev];
      });
      setHasMoreBefore(res.data.hasMoreBefore);
      setOldestCursor(res.data.oldestCursor);
    }
  };

  const displayedMessages = useMemo(() => {
    if (searchResults !== null) return searchResults;
    if (viewMode === 'pinned' || mobilePanel === 'pinned') {
      return pinnedMessages.length > 0
        ? pinnedMessages
        : messages.filter((m) => m.pinned);
    }
    return messages;
  }, [searchResults, viewMode, mobilePanel, pinnedMessages, messages]);

  // Collect image gallery items from currently displayed messages for lightbox navigation
  const galleryItems = useMemo<LightboxMediaItem[]>(() => {
    const list: LightboxMediaItem[] = [];
    for (const m of displayedMessages) {
      for (const att of m.attachments) {
        if (att.isImage && (att.url || att.proxyUrl)) {
          list.push({
            url: (att.url || att.proxyUrl)!,
            label: att.filename,
          });
        }
      }
      for (const emb of m.embeds) {
        if (emb.imageUrl) {
          list.push({
            url: emb.imageUrl,
            label: emb.title || 'Embed Image',
          });
        }
      }
    }
    return list;
  }, [displayedMessages]);

  const openLightboxForUrl = (url: string, label: string) => {
    const foundIdx = galleryItems.findIndex((item) => item.url === url);
    if (foundIdx >= 0) {
      setDirectLightboxItem(null);
      setLightboxIndex(foundIdx);
    } else {
      setDirectLightboxItem({ url, label });
      setLightboxIndex(0);
    }
    setLightboxOpen(true);
  };

  const handleScrollContainer = () => {
    const el = feedScrollRef.current;
    if (!el) return;
    const distFromBottom = el.scrollHeight - el.scrollTop - el.clientHeight;
    isNearBottomRef.current = distFromBottom < 120;
    if (isNearBottomRef.current && unseenUpdatesCount > 0) {
      setUnseenUpdatesCount(0);
    }
  };

  const jumpToLatest = () => {
    feedBottomRef.current?.scrollIntoView({ behavior: 'smooth' });
    setUnseenUpdatesCount(0);
  };

  const renderChannelList = () => (
    <div className="space-y-5">
      <div className="border border-white/10 bg-[#0A090F] p-4">
        <div className="flex items-center justify-between gap-2">
          <span className="font-mono text-[10px] uppercase tracking-[0.2em] text-[#A855F7]">
            Rivalz Discord Mirror
          </span>
          <span className="inline-flex items-center gap-1 font-mono text-[10px] uppercase tracking-wider text-[#8E8B98]">
            <Lock className="h-3 w-3 text-[#A855F7]" />
            Read-Only
          </span>
        </div>
        <div className="mt-2 font-display text-base font-bold text-white">
          Official Guild Feed
        </div>
        <div className="mt-1 font-mono text-[11px] text-[#726E7C] tabular-nums">
          Guild ID · {OFFICIAL_RIVALZ_CONFIG.discord.guildId}
        </div>
      </div>

      <div>
        <div className="mb-2 flex items-center justify-between px-1 font-mono text-[10px] uppercase tracking-[0.18em] text-[#726E7C]">
          <span>Authorized Channels ({channels.length})</span>
          <ShieldCheck className="h-3.5 w-3.5 text-[#A855F7]" />
        </div>
        <ul className="space-y-1">
          {channels.map((ch) => {
            const selected = ch.id === activeChannel.id;
            return (
              <li key={ch.id}>
                <button
                  type="button"
                  onClick={() => handleSelectChannel(ch.id)}
                  className={`flex min-h-[44px] w-full items-center justify-between gap-2 border px-3 py-2.5 text-left transition-colors ${
                    selected
                      ? 'border-[#8429E8]/70 bg-[#8429E8]/15 text-white'
                      : 'border-white/[0.08] bg-[#0A090F] text-[#A4A0AC] hover:border-white/25 hover:text-white'
                  }`}
                >
                  <span className="flex min-w-0 items-center gap-2">
                    {ch.type === 'announcement' ? (
                      <Megaphone className="h-4 w-4 shrink-0 text-[#C084FC]" />
                    ) : (
                      <Hash className="h-4 w-4 shrink-0 text-[#8E8B98]" />
                    )}
                    <span className="truncate text-sm font-medium">
                      {ch.name}
                    </span>
                  </span>
                  {typeof ch.pinnedCount === 'number' && ch.pinnedCount > 0 && (
                    <span className="shrink-0 font-mono text-[10px] text-[#8E8B98] tabular-nums">
                      {ch.pinnedCount} pin
                    </span>
                  )}
                </button>
              </li>
            );
          })}
        </ul>
      </div>

      <div className="space-y-2 border border-white/10 bg-[#0A090F] p-4">
        <div className="font-mono text-[10px] uppercase tracking-[0.18em] text-[#726E7C]">
          Synchronization Diagnostics
        </div>
        <div className="flex items-center justify-between text-xs">
          <span className="text-[#9A96A4]">WebSocket</span>
          <span className="inline-flex items-center gap-1.5 font-mono uppercase text-white">
            <Radio
              className={`h-3 w-3 ${
                wsState === 'connected' ? 'text-emerald-400' : 'text-amber-400'
              }`}
            />
            {wsState === 'connected' ? 'Live' : wsState.replace('_', ' ')}
          </span>
        </div>
        <div className="flex items-center justify-between text-xs">
          <span className="text-[#9A96A4]">Discord Sync</span>
          <span className="font-mono uppercase text-zinc-300">
            {syncStatus ? syncStatus.state : backendAvailable ? 'Active' : 'Pending'}
          </span>
        </div>
        {syncedAtIso && (
          <div className="border-t border-white/[0.06] pt-2 font-mono text-[10px] text-[#726E7C]">
            Updated {formatIsoDateTime(syncedAtIso)}
          </div>
        )}
      </div>

      <div className="space-y-2">
        <a
          href={activeChannel.discordUrl}
          target="_blank"
          rel="noopener noreferrer"
          className="flex min-h-[44px] w-full items-center justify-between border border-[#8429E8]/50 bg-[#8429E8]/15 px-3.5 py-2.5 font-mono text-[11px] uppercase tracking-[0.15em] text-white transition-colors hover:bg-[#8429E8]/30"
        >
          <span>Open in Discord</span>
          <ExternalLink className="h-3.5 w-3.5" />
        </a>
        {BRAND_CONFIG.discordInviteUrl && (
          <a
            href={BRAND_CONFIG.discordInviteUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="flex min-h-[44px] w-full items-center justify-between border border-white/15 bg-[#0A090F] px-3.5 py-2.5 font-mono text-[11px] uppercase tracking-[0.15em] text-[#D4D0DE] transition-colors hover:border-[#8429E8]/60 hover:text-white"
          >
            <span className="inline-flex items-center gap-2">
              <DiscordIcon size={14} className="text-[#A855F7]" />
              <span>Join Rivalz Discord</span>
            </span>
            <ArrowUpRight className="h-3.5 w-3.5" />
          </a>
        )}
      </div>
    </div>
  );

  const renderRightContext = () => (
    <div className="space-y-5">
      <div className="border border-white/10 bg-[#0A090F] p-4 space-y-3">
        <div className="font-mono text-[10px] uppercase tracking-[0.2em] text-[#A855F7]">
          Channel Information
        </div>
        <div className="flex items-center gap-2 text-base font-bold text-white">
          <Megaphone className="h-4 w-4 text-[#C084FC]" />
          <span>#{activeChannel.name}</span>
        </div>
        {activeChannel.topic && (
          <p className="text-xs leading-relaxed text-[#A4A0AC]">
            {activeChannel.topic}
          </p>
        )}
        <dl className="space-y-2 border-t border-white/[0.06] pt-3 font-mono text-[11px] tabular-nums">
          <div className="flex items-center justify-between gap-2">
            <dt className="text-[#726E7C]">Server ID</dt>
            <dd className="text-[#D4D0DE]">
              {OFFICIAL_RIVALZ_CONFIG.discord.guildId}
            </dd>
          </div>
          <div className="flex items-center justify-between gap-2">
            <dt className="text-[#726E7C]">Channel ID</dt>
            <dd className="text-[#D4D0DE]">{activeChannel.id}</dd>
          </div>
          <div className="flex items-center justify-between gap-2">
            <dt className="text-[#726E7C]">Access Policy</dt>
            <dd className="text-emerald-400">Authorized Read-Only</dd>
          </div>
        </dl>
      </div>

      <div className="border border-white/10 bg-[#0A090F] p-4 space-y-3">
        <div className="flex items-center justify-between">
          <span className="font-mono text-[10px] uppercase tracking-[0.2em] text-[#F2BC45]">
            Pinned Announcements
          </span>
          <Pin className="h-3.5 w-3.5 text-[#F2BC45]" />
        </div>
        {pinnedMessages.length === 0 ? (
          <p className="text-xs leading-relaxed text-[#726E7C]">
            {backendAvailable
              ? 'No pinned messages currently synced in this channel.'
              : 'Pinned announcements will appear automatically once Discord sync is live on Antigravity.'}
          </p>
        ) : (
          <ul className="space-y-2.5">
            {pinnedMessages.slice(0, 6).map((pin) => (
              <li
                key={pin.id}
                className="border border-white/[0.08] bg-[#060509] p-3 text-xs"
              >
                <div className="flex items-center justify-between gap-2 font-mono text-[10px] text-[#8E8B98]">
                  <span className="truncate font-semibold text-white">
                    {pin.author.displayName}
                  </span>
                  <span>{formatIsoDateShort(pin.createdAtIso)}</span>
                </div>
                <p className="mt-1 line-clamp-3 text-[#C8C4D4]">
                  {pin.content ||
                    pin.embeds[0]?.title ||
                    'Pinned attachment / embed'}
                </p>
              </li>
            ))}
          </ul>
        )}
      </div>

      <div className="border border-white/10 bg-[#0A090F] p-4 space-y-2.5">
        <div className="font-mono text-[10px] uppercase tracking-[0.2em] text-[#726E7C]">
          Rivalz Public Links
        </div>
        <button
          type="button"
          onClick={() => void copyIp()}
          className="flex min-h-[44px] w-full items-center justify-between border border-white/10 bg-[#060509] px-3 py-2 font-mono text-xs text-[#E4E0EE] transition-colors hover:border-[#8429E8]"
        >
          <span className="flex items-center gap-2">
            <Server className="h-3.5 w-3.5 text-[#A855F7]" />
            {serverAddress}
          </span>
          {copied ? (
            <Check className="h-3.5 w-3.5 text-emerald-400" />
          ) : (
            <Copy className="h-3.5 w-3.5 text-[#8E8B98]" />
          )}
        </button>
        <button
          type="button"
          onClick={() => navigateWithTransition('/events')}
          className="flex min-h-[44px] w-full items-center justify-between border border-white/10 bg-[#060509] px-3 py-2 font-mono text-[11px] uppercase tracking-[0.14em] text-[#D4D0DE] transition-colors hover:border-[#8429E8] hover:text-white"
        >
          <span>Upcoming Events</span>
          <ArrowUpRight className="h-3.5 w-3.5 text-[#A855F7]" />
        </button>
        <button
          type="button"
          onClick={() => navigateWithTransition('/rules')}
          className="flex min-h-[44px] w-full items-center justify-between border border-white/10 bg-[#060509] px-3 py-2 font-mono text-[11px] uppercase tracking-[0.14em] text-[#D4D0DE] transition-colors hover:border-[#8429E8] hover:text-white"
        >
          <span>Server Rules &amp; Governance</span>
          <ArrowUpRight className="h-3.5 w-3.5 text-[#A855F7]" />
        </button>
      </div>
    </div>
  );

  return (
    <div className="min-h-[100dvh] w-full bg-[#07060A] px-4 pt-[calc(88px+var(--safe-top))] pb-[max(4rem,var(--safe-bottom))] text-[#F5F3F8] sm:px-6 lg:px-10">
      <div className="mx-auto max-w-[1400px] space-y-6">
        {/* Page Header */}
        <header className="flex flex-col gap-4 border-b border-white/[0.08] pb-6 lg:flex-row lg:items-end lg:justify-between">
          <div className="space-y-2">
            <div className="flex flex-wrap items-center gap-2 font-mono text-[11px] uppercase tracking-[0.2em] text-[#A855F7]">
              <span>Rivalz Social</span>
              <span className="text-[#45414F]">·</span>
              <span className="text-[#D4D0DE]">Authorized Discord Mirror</span>
              <span className="text-[#45414F]">·</span>
              <span className="text-[#8E8B98]">Read-Only Public Viewer</span>
            </div>
            <h1 className="font-minecraft text-3xl font-bold tracking-[-0.01em] text-white sm:text-5xl">
              Community &amp; Announcements
            </h1>
            <p className="max-w-2xl text-sm text-[#9A96A4]">
              Live public mirror of authorized Rivalz SMP Discord channels
              with preserved markdown, embeds, attachments, pinned posts, and
              history navigation.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            {BRAND_CONFIG.discordInviteUrl && (
              <a
                href={BRAND_CONFIG.discordInviteUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex min-h-[44px] items-center gap-2 border border-white/15 bg-[#0A090F] px-3.5 py-2 font-mono text-[11px] uppercase tracking-[0.16em] text-[#E5E2EE] transition-colors hover:border-[#8429E8]/65 hover:text-white"
              >
                <DiscordIcon size={14} className="text-[#A855F7]" />
                <span>Join Discord</span>
              </a>
            )}
            <a
              href={OFFICIAL_RIVALZ_CONFIG.discord.initialChannelUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex min-h-[44px] items-center gap-2 border border-[#8429E8]/55 bg-[#8429E8]/15 px-4 py-2 font-mono text-[11px] uppercase tracking-[0.16em] text-white transition-colors hover:bg-[#8429E8]/30"
            >
              <span>Open in Discord</span>
              <ExternalLink className="h-3.5 w-3.5" />
            </a>
            <button
              type="button"
              onClick={() =>
                void loadChannelData(selectedChannelId, true)
              }
              className="inline-flex min-h-[44px] items-center gap-2 border border-white/15 bg-[#0A090F] px-3.5 py-2 font-mono text-[11px] uppercase tracking-[0.16em] text-[#D4D0DE] transition-colors hover:border-white/35 hover:text-white"
            >
              <RefreshCw
                className={`h-3.5 w-3.5 ${loadingFeed ? 'animate-spin' : ''}`}
              />
              <span>Refresh</span>
            </button>
          </div>
        </header>

        {/* Mobile Channel Switcher + Sub-View Tabs */}
        <div className="space-y-3 lg:hidden">
          <div className="flex items-center justify-between gap-2">
            <button
              type="button"
              onClick={() => setMobileChannelsOpen(true)}
              className="inline-flex min-h-[44px] flex-1 items-center justify-between border border-white/15 bg-[#0A090F] px-3.5 py-2 text-left text-sm font-medium text-white"
            >
              <span className="flex min-w-0 items-center gap-2">
                <Menu className="h-4 w-4 text-[#A855F7]" />
                <span className="truncate">#{activeChannel.name}</span>
              </span>
              <span className="font-mono text-[10px] uppercase tracking-wider text-[#8E8B98]">
                Channels
              </span>
            </button>
          </div>

          <div
            role="tablist"
            aria-label="Community view sections"
            className="grid grid-cols-3 border border-white/10 bg-[#0A090F]"
          >
            {(
              [
                { id: 'feed', label: 'Feed' },
                { id: 'pinned', label: `Pinned (${pinnedMessages.length})` },
                { id: 'info', label: 'Info' },
              ] as const
            ).map((tab) => {
              const active = mobilePanel === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  onClick={() => setMobilePanel(tab.id)}
                  className={`min-h-[44px] px-2 font-mono text-[11px] uppercase tracking-[0.14em] transition-colors ${
                    active
                      ? 'bg-[#8429E8]/20 text-white border-b-2 border-[#8429E8]'
                      : 'text-[#8E8B98]'
                  }`}
                >
                  {tab.label}
                </button>
              );
            })}
          </div>
        </div>

        {/* Mobile Slide-Over Channel Drawer */}
        {mobileChannelsOpen && (
          <div
            role="dialog"
            aria-modal="true"
            aria-label="Authorized Discord channels"
            onClick={() => setMobileChannelsOpen(false)}
            className="fixed inset-0 z-[110] flex bg-black/80 lg:hidden"
          >
            <div
              onClick={(e) => e.stopPropagation()}
              className="h-full w-80 max-w-[85vw] overflow-y-auto border-r border-white/15 bg-[#07060A] p-4"
            >
              <div className="mb-4 flex items-center justify-between border-b border-white/10 pb-3">
                <span className="font-mono text-xs uppercase tracking-[0.18em] text-white">
                  Authorized Channels
                </span>
                <button
                  type="button"
                  onClick={() => setMobileChannelsOpen(false)}
                  aria-label="Close channels drawer"
                  className="inline-flex h-11 w-11 items-center justify-center border border-white/15 text-zinc-300"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
              {renderChannelList()}
            </div>
          </div>
        )}

        {/* 3-Column Desktop / Responsive Body */}
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
          {/* Left Column (Desktop) */}
          <aside className="hidden lg:col-span-3 lg:block">
            {renderChannelList()}
          </aside>

          {/* Center Feed */}
          <section
            aria-label="Channel message feed"
            className={`lg:col-span-6 ${
              mobilePanel === 'info' ? 'hidden lg:block' : 'block'
            }`}
          >
            <div className="flex flex-col border border-white/10 bg-[#050408]">
              {/* Channel Toolbar */}
              <div className="flex flex-col gap-3 border-b border-white/10 bg-[#0A090F] p-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex min-w-0 items-center gap-2">
                    <Megaphone className="h-4 w-4 shrink-0 text-[#C084FC]" />
                    <h2 className="truncate font-display text-lg font-bold text-white">
                      #{activeChannel.name}
                    </h2>
                    <span className="font-mono text-[10px] uppercase tracking-wider text-[#726E7C]">
                      Read-Only
                    </span>
                  </div>

                  <div className="hidden lg:flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => setViewMode('feed')}
                      className={`min-h-[36px] border px-2.5 font-mono text-[10px] uppercase tracking-[0.14em] transition-colors ${
                        viewMode === 'feed'
                          ? 'border-[#8429E8] bg-[#8429E8]/15 text-white'
                          : 'border-white/10 text-[#8E8B98] hover:text-white'
                      }`}
                    >
                      All Posts
                    </button>
                    <button
                      type="button"
                      onClick={() => setViewMode('pinned')}
                      className={`inline-flex min-h-[36px] items-center gap-1.5 border px-2.5 font-mono text-[10px] uppercase tracking-[0.14em] transition-colors ${
                        viewMode === 'pinned'
                          ? 'border-[#F2BC45] bg-[#F2BC45]/15 text-white'
                          : 'border-white/10 text-[#8E8B98] hover:text-white'
                      }`}
                    >
                      <Pin className="h-3 w-3" />
                      Pinned ({pinnedMessages.length})
                    </button>
                  </div>
                </div>

                {/* Search Input */}
                <div className="relative">
                  <Search className="pointer-events-none absolute top-1/2 left-3 h-3.5 w-3.5 -translate-y-1/2 text-[#726E7C]" />
                  <input
                    type="text"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder={`Search messages in #${activeChannel.name}...`}
                    aria-label={`Search messages in ${activeChannel.name}`}
                    className="min-h-[44px] w-full border border-white/10 bg-[#050408] py-2 pr-9 pl-9 text-xs text-white placeholder-[#726E7C] outline-none focus:border-[#8429E8]"
                  />
                  {searchQuery && (
                    <button
                      type="button"
                      onClick={() => setSearchQuery('')}
                      aria-label="Clear search"
                      className="absolute top-1/2 right-2 flex h-8 w-8 -translate-y-1/2 items-center justify-center text-[#8E8B98] hover:text-white"
                    >
                      <X className="h-3.5 w-3.5" />
                    </button>
                  )}
                </div>
              </div>

              {/* Scrollable Feed Area */}
              <div
                ref={feedScrollRef}
                onScroll={handleScrollContainer}
                className="relative min-h-[440px] max-h-[72dvh] overflow-y-auto p-4 sm:p-5"
              >
                {hasMoreBefore && searchResults === null && viewMode === 'feed' && (
                  <div className="mb-4 flex justify-center">
                    <button
                      type="button"
                      onClick={() => void handleLoadOlder()}
                      disabled={loadingOlder}
                      className="inline-flex min-h-[44px] items-center gap-2 border border-white/15 bg-[#0A090F] px-4 py-2 font-mono text-[11px] uppercase tracking-[0.15em] text-[#D4D0DE] transition-colors hover:border-[#8429E8] hover:text-white disabled:opacity-50"
                    >
                      {loadingOlder ? 'Loading History...' : 'Load Older Messages'}
                    </button>
                  </div>
                )}

                {loadingFeed ? (
                  <div className="flex min-h-[320px] items-center justify-center font-mono text-xs uppercase tracking-[0.16em] text-[#8E8B98]">
                    Synchronizing authorized Discord channel...
                  </div>
                ) : !backendAvailable ? (
                  <div className="flex min-h-[360px] flex-col items-start justify-center space-y-4 border border-white/[0.08] bg-[#08070C] p-6">
                    <div className="flex items-center gap-2 font-mono text-[11px] uppercase tracking-[0.2em] text-[#F2BC45]">
                      <MessageSquare className="h-4 w-4" />
                      <span>Discord Sync Pending Backend Deployment</span>
                    </div>
                    <h3 className="font-display text-xl font-bold text-white">
                      Awaiting Antigravity Discord Channel Mirror
                    </h3>
                    <p className="max-w-lg text-sm leading-relaxed text-[#A4A0AC]">
                      {errorMsg ||
                        'Rivalz Core has not yet enabled the read-only Discord synchronization endpoints. RivalzSmp never invents or caches fictional community messages.'}
                    </p>
                    <div className="border-t border-white/[0.08] pt-4 text-xs text-[#8E8B98] space-y-1 font-mono">
                      <div>
                        Authorized Guild:{' '}
                        <span className="text-white">
                          {OFFICIAL_RIVALZ_CONFIG.discord.guildId}
                        </span>
                      </div>
                      <div>
                        Authorized Channel:{' '}
                        <span className="text-white">
                          {OFFICIAL_RIVALZ_CONFIG.discord.initialAuthorizedChannelId}
                        </span>
                      </div>
                    </div>
                    <div className="flex flex-wrap items-center gap-3 pt-2">
                      <a
                        href={OFFICIAL_RIVALZ_CONFIG.discord.initialChannelUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex min-h-[44px] items-center gap-2 border border-[#8429E8] bg-[#8429E8]/20 px-4 py-2 font-mono text-[11px] uppercase tracking-[0.16em] text-white transition-colors hover:bg-[#8429E8]/35"
                      >
                        <span>View Directly in Discord</span>
                        <ExternalLink className="h-3.5 w-3.5" />
                      </a>
                      <button
                        type="button"
                        onClick={() =>
                          void loadChannelData(selectedChannelId, true)
                        }
                        className="inline-flex min-h-[44px] items-center gap-2 border border-white/15 px-4 py-2 font-mono text-[11px] uppercase tracking-[0.16em] text-[#D4D0DE] transition-colors hover:border-white/35 hover:text-white"
                      >
                        <RefreshCw className="h-3.5 w-3.5" />
                        <span>Retry Sync</span>
                      </button>
                    </div>
                  </div>
                ) : searching ? (
                  <div className="py-12 text-center font-mono text-xs uppercase tracking-[0.16em] text-[#8E8B98]">
                    Searching channel history...
                  </div>
                ) : displayedMessages.length === 0 ? (
                  <div className="py-16 text-center space-y-2">
                    <p className="font-mono text-xs uppercase tracking-[0.16em] text-[#8E8B98]">
                      {searchResults !== null
                        ? `No synced messages matched "${searchQuery.trim()}".`
                        : '0 Messages Synced Yet'}
                    </p>
                    <p className="text-xs text-[#726E7C]">
                      New posts in #{activeChannel.name} will appear automatically once posted in Discord.
                    </p>
                  </div>
                ) : (
                  <div className="space-y-1">
                    {displayedMessages.map((msg, idx) => {
                      const prevMsg = idx > 0 ? displayedMessages[idx - 1] : null;
                      const currentDay = formatDateDivider(msg.createdAtIso);
                      const prevDay = prevMsg
                        ? formatDateDivider(prevMsg.createdAtIso)
                        : null;
                      const showDateDivider = idx === 0 || currentDay !== prevDay;

                      const timeDeltaMs = prevMsg
                        ? Date.parse(msg.createdAtIso) -
                          Date.parse(prevMsg.createdAtIso)
                        : Infinity;
                      const isGrouped =
                        !showDateDivider &&
                        prevMsg !== null &&
                        prevMsg.author.id === msg.author.id &&
                        !msg.replyPreview &&
                        Number.isFinite(timeDeltaMs) &&
                        timeDeltaMs < 5 * 60 * 1000;

                      const avatarInitial = sanitizeDisplayText(
                        msg.author.displayName,
                        'R',
                        2,
                      )
                        .charAt(0)
                        .toUpperCase();

                      return (
                        <React.Fragment key={msg.id}>
                          {showDateDivider && (
                            <div className="my-4 flex items-center gap-3">
                              <span className="h-px flex-1 bg-white/[0.08]" />
                              <span className="font-mono text-[10px] uppercase tracking-[0.18em] text-[#726E7C]">
                                {currentDay}
                              </span>
                              <span className="h-px flex-1 bg-white/[0.08]" />
                            </div>
                          )}

                          <article
                            className={`group px-2 py-1.5 transition-colors hover:bg-white/[0.025] ${
                              isGrouped ? 'pl-[52px]' : 'mt-3'
                            }`}
                          >
                            {msg.replyPreview && (
                              <div className="mb-1 flex items-center gap-2 pl-[44px] font-mono text-[11px] text-[#8E8B98]">
                                <span className="h-2.5 w-4 border-t border-l border-[#8429E8]/60" />
                                <span className="font-semibold text-[#C084FC]">
                                  @{msg.replyPreview.authorName}
                                </span>
                                <span className="truncate">
                                  {msg.replyPreview.excerpt}
                                </span>
                              </div>
                            )}

                            <div className="flex items-start gap-3">
                              {!isGrouped && (
                                <div className="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center overflow-hidden border border-white/15 bg-[#12101A] font-display text-sm font-bold text-white">
                                  {msg.author.avatarUrl ? (
                                    <img
                                      src={msg.author.avatarUrl}
                                      alt={msg.author.displayName}
                                      loading="lazy"
                                      className="h-full w-full object-cover"
                                    />
                                  ) : (
                                    <span>{avatarInitial}</span>
                                  )}
                                </div>
                              )}

                              <div className="min-w-0 flex-1 space-y-1">
                                {!isGrouped && (
                                  <div className="flex flex-wrap items-baseline gap-2">
                                    <span
                                      className="text-sm font-semibold text-white"
                                      style={{
                                        color:
                                          msg.author.roleColorHex || '#FFFFFF',
                                      }}
                                    >
                                      {msg.author.displayName}
                                    </span>
                                    {msg.author.roleLabel && (
                                      <span className="font-mono text-[10px] uppercase tracking-[0.12em] text-[#C084FC]">
                                        {msg.author.roleLabel}
                                      </span>
                                    )}
                                    {msg.author.isBot && (
                                      <span className="border border-[#8429E8]/50 bg-[#8429E8]/20 px-1.5 py-0.5 font-mono text-[9px] uppercase tracking-wider text-[#E9D5FF]">
                                        BOT
                                      </span>
                                    )}
                                    <time
                                      dateTime={msg.createdAtIso}
                                      className="font-mono text-[11px] text-[#726E7C]"
                                    >
                                      {formatMessageTime(msg.createdAtIso)}
                                    </time>
                                    {msg.editedAtIso && (
                                      <span className="font-mono text-[10px] text-[#726E7C]">
                                        (edited)
                                      </span>
                                    )}
                                    {msg.pinned && (
                                      <span className="inline-flex items-center gap-1 font-mono text-[10px] uppercase tracking-wider text-[#F2BC45]">
                                        <Pin className="h-2.5 w-2.5" />
                                        Pinned
                                      </span>
                                    )}
                                  </div>
                                )}

                                {msg.content && (
                                  <DiscordMarkdown content={msg.content} />
                                )}

                                {msg.attachments.length > 0 && (
                                  <div className="mt-2 space-y-2">
                                    {msg.attachments.map((att) => (
                                      <AttachmentView
                                        key={att.id}
                                        att={att}
                                        onInspectImage={openLightboxForUrl}
                                      />
                                    ))}
                                  </div>
                                )}

                                {msg.embeds.length > 0 && (
                                  <div className="space-y-2">
                                    {msg.embeds.map((emb, eIdx) => (
                                      <DiscordEmbedCard
                                        key={eIdx}
                                        embed={emb}
                                        onInspectImage={openLightboxForUrl}
                                      />
                                    ))}
                                  </div>
                                )}

                                {msg.reactions.length > 0 && (
                                  <div className="mt-2 flex flex-wrap items-center gap-1.5">
                                    {msg.reactions.map((rx, rIdx) => (
                                      <span
                                        key={`${rx.emoji}-${rIdx}`}
                                        className="inline-flex items-center gap-1.5 border border-white/10 bg-[#0A090F] px-2 py-0.5 font-mono text-[11px] text-[#D4D0DE] tabular-nums"
                                      >
                                        {rx.emojiUrl ? (
                                          <img
                                            src={rx.emojiUrl}
                                            alt={rx.emoji}
                                            className="h-3.5 w-3.5 object-contain"
                                          />
                                        ) : (
                                          <span>{rx.emoji}</span>
                                        )}
                                        <span>{rx.count}</span>
                                      </span>
                                    ))}
                                  </div>
                                )}

                                {msg.discordJumpUrl && (
                                  <div className="pt-1 opacity-0 transition-opacity group-hover:opacity-100 focus-within:opacity-100">
                                    <a
                                      href={msg.discordJumpUrl}
                                      target="_blank"
                                      rel="noopener noreferrer"
                                      className="inline-flex items-center gap-1 font-mono text-[10px] uppercase tracking-[0.14em] text-[#8E8B98] hover:text-[#C084FC]"
                                    >
                                      <span>Open Message in Discord</span>
                                      <ExternalLink className="h-3 w-3" />
                                    </a>
                                  </div>
                                )}
                              </div>
                            </div>
                          </article>
                        </React.Fragment>
                      );
                    })}
                    <div ref={feedBottomRef} />
                  </div>
                )}

                {unseenUpdatesCount > 0 && (
                  <button
                    type="button"
                    onClick={jumpToLatest}
                    className="sticky bottom-3 left-1/2 z-20 -translate-x-1/2 inline-flex min-h-[44px] items-center gap-2 border border-[#8429E8] bg-[#0B0912]/95 px-4 py-2 font-mono text-[11px] uppercase tracking-[0.14em] text-white shadow-xl"
                  >
                    <ArrowDown className="h-3.5 w-3.5 text-[#C084FC]" />
                    <span>
                      {unseenUpdatesCount} New Message
                      {unseenUpdatesCount === 1 ? '' : 's'}
                    </span>
                  </button>
                )}
              </div>

              {/* Read-Only Footer Banner */}
              <div className="flex flex-wrap items-center justify-between gap-3 border-t border-white/10 bg-[#0A090F] px-4 py-3 text-xs text-[#8E8B98]">
                <span className="inline-flex items-center gap-2">
                  <Lock className="h-3.5 w-3.5 text-[#A855F7]" />
                  <span>
                    Read-only public Discord mirror · Participation happens inside Discord.
                  </span>
                </span>
                <a
                  href={activeChannel.discordUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 font-mono text-[11px] uppercase tracking-[0.14em] text-[#C084FC] hover:text-white"
                >
                  <span>Open in Discord</span>
                  <ExternalLink className="h-3 w-3" />
                </a>
              </div>
            </div>
          </section>

          {/* Right Context Panel (Desktop + Mobile Info Tab) */}
          <aside
            className={`lg:col-span-3 ${
              mobilePanel === 'info' ? 'block' : 'hidden lg:block'
            }`}
          >
            {renderRightContext()}
          </aside>
        </div>
      </div>

      <DiscordMediaLightbox
        items={directLightboxItem ? [directLightboxItem] : galleryItems}
        initialIndex={lightboxIndex}
        open={lightboxOpen}
        onClose={() => setLightboxOpen(false)}
      />
    </div>
  );
};
