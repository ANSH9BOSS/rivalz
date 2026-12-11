import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ArrowUpRight,
  Calendar,
  Clock,
  ExternalLink,
  MapPin,
  Radio,
  RefreshCw,
  ShieldAlert,
  Sparkles,
  Trophy,
  Users,
} from 'lucide-react';
import type {
  ApiMeta,
  RivalzEventStatus,
  RivalzEventSummary,
} from '../types/rivalzCore';
import { OFFICIAL_RIVALZ_CONFIG } from '../config/officialConfig';
import { rivalzApiClient } from '../services/rivalzApiClient';
import { rivalzWsClient } from '../services/rivalzWsClient';
import { useRouteTransition } from '../engine/transitions/TransitionContext';
import { setRouteSeo } from '../utils/seo';
import {
  formatIsoDateTime,
  sanitizeSafeExternalUrl,
} from '../utils/security';
import { BackendStateNotice } from '../components/common/BackendStateNotice';

type EventFilterStatus = 'all' | RivalzEventStatus;

const STATUS_TABS: Array<{ id: EventFilterStatus; label: string }> = [
  { id: 'all', label: 'All Events' },
  { id: 'upcoming', label: 'Upcoming' },
  { id: 'live', label: 'Live' },
  { id: 'completed', label: 'Completed' },
  { id: 'cancelled', label: 'Cancelled' },
  { id: 'archived', label: 'Archived' },
];

const STATUS_BADGE_STYLE: Record<
  RivalzEventStatus,
  { border: string; text: string; bg: string; label: string }
> = {
  upcoming: {
    border: 'border-[#A855F7]/50',
    text: 'text-[#D8B4FE]',
    bg: 'bg-[#8429E8]/15',
    label: 'Upcoming',
  },
  live: {
    border: 'border-emerald-400/60',
    text: 'text-emerald-300',
    bg: 'bg-emerald-500/15',
    label: 'Live Now',
  },
  completed: {
    border: 'border-[#F2BC45]/45',
    text: 'text-[#F2BC45]',
    bg: 'bg-[#F2BC45]/10',
    label: 'Completed',
  },
  cancelled: {
    border: 'border-rose-500/45',
    text: 'text-rose-300',
    bg: 'bg-rose-500/10',
    label: 'Cancelled',
  },
  archived: {
    border: 'border-white/20',
    text: 'text-[#8E8B98]',
    bg: 'bg-white/[0.04]',
    label: 'Archived',
  },
};

function getLocalTimezoneName(): string {
  try {
    const parts = new Intl.DateTimeFormat(undefined, {
      timeZoneName: 'short',
    }).formatToParts(new Date());
    return parts.find((p) => p.type === 'timeZoneName')?.value || 'Local Time';
  } catch {
    return 'Local Time';
  }
}

function formatEventLocalDateTime(
  iso: string | null,
  backendTimezoneLabel: string | null,
): string {
  if (!iso) return 'Schedule TBA';
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return 'Schedule TBA';
  try {
    const formatted = new Intl.DateTimeFormat(undefined, {
      month: 'short',
      day: 'numeric',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
      timeZoneName: 'short',
    }).format(date);
    return backendTimezoneLabel
      ? `${formatted} (${backendTimezoneLabel})`
      : formatted;
  } catch {
    return formatIsoDateTime(iso);
  }
}

function formatRemainingDuration(ms: number): string {
  const totalSec = Math.max(0, Math.floor(ms / 1000));
  const days = Math.floor(totalSec / 86400);
  const hours = Math.floor((totalSec % 86400) / 3600);
  const mins = Math.floor((totalSec % 3600) / 60);
  const secs = totalSec % 60;
  if (days > 0) return `${days}d ${hours}h ${mins}m`;
  if (hours > 0) return `${hours}h ${mins}m ${secs}s`;
  return `${mins}m ${secs}s`;
}

export const EventsPage: React.FC = () => {
  const { navigateWithTransition } = useRouteTransition();
  const [events, setEvents] = useState<RivalzEventSummary[]>([]);
  const [filter, setFilter] = useState<EventFilterStatus>('all');
  const [categoryFilter, setCategoryFilter] = useState<string>('all');
  const [status, setStatus] = useState<
    'loading' | 'ready' | 'stale' | 'unavailable'
  >('loading');
  const [isNotFoundEndpoint, setIsNotFoundEndpoint] = useState(false);
  const [meta, setMeta] = useState<ApiMeta | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [nowMs, setNowMs] = useState<number>(() => Date.now());
  const localTz = useMemo(() => getLocalTimezoneName(), []);

  useEffect(() => {
    setRouteSeo({
      title: 'Competitive Events — RivalzSmp',
      description:
        'Verified Rivalz SMP tournaments, competitive seasons, arena brackets, and live event schedules.',
      canonicalPath: '/events',
    });
  }, []);

  useEffect(() => {
    const timer = window.setInterval(() => setNowMs(Date.now()), 1000);
    return () => window.clearInterval(timer);
  }, []);

  const loadEvents = useCallback(
    async (bypassCache = false, signal?: AbortSignal) => {
      setStatus('loading');
      setErrorMsg(null);
      setIsNotFoundEndpoint(false);

      const res = await rivalzApiClient.getEvents(
        undefined,
        60,
        0,
        signal,
        bypassCache,
      );
      if (signal?.aborted) return;

      setMeta(res.meta);
      if (res.ok && res.data) {
        setEvents(res.data.items);
        setStatus(res.status === 'stale' ? 'stale' : 'ready');
        setErrorMsg(res.errorMessage);
      } else {
        setEvents([]);
        setIsNotFoundEndpoint(res.status === 'not_found');
        setStatus('unavailable');
        setErrorMsg(
          res.status === 'not_found'
            ? 'Competitive Events endpoints are awaiting deployment on the Antigravity backend.'
            : res.errorMessage,
        );
      }
    },
    [],
  );

  useEffect(() => {
    const ctrl = new AbortController();
    void loadEvents(false, ctrl.signal);
    return () => ctrl.abort();
  }, [loadEvents]);

  useEffect(() => {
    const unsub = rivalzWsClient.subscribeEvents((ev) => {
      if (ev.type === 'event_created') {
        rivalzApiClient.invalidateCache('events:');
        setEvents((prev) => {
          if (prev.some((e) => e.id === ev.payload.id)) return prev;
          return [ev.payload, ...prev];
        });
      } else if (ev.type === 'event_updated') {
        rivalzApiClient.invalidateCache('events:');
        setEvents((prev) => {
          const exists = prev.some((e) => e.id === ev.payload.id);
          return exists
            ? prev.map((e) => (e.id === ev.payload.id ? ev.payload : e))
            : [ev.payload, ...prev];
        });
      }
    });
    return () => unsub();
  }, []);

  const categories = useMemo(() => {
    const set = new Set<string>();
    for (const item of events) {
      if (item.category) set.add(item.category);
    }
    return ['all', ...Array.from(set).sort()];
  }, [events]);

  const countsByStatus = useMemo(() => {
    const counts: Record<EventFilterStatus, number> = {
      all: events.length,
      upcoming: 0,
      live: 0,
      completed: 0,
      cancelled: 0,
      archived: 0,
    };
    for (const item of events) {
      counts[item.status] += 1;
    }
    return counts;
  }, [events]);

  const filteredEvents = useMemo(() => {
    return events.filter((item) => {
      if (filter !== 'all' && item.status !== filter) return false;
      if (categoryFilter !== 'all' && item.category !== categoryFilter) {
        return false;
      }
      return true;
    });
  }, [events, filter, categoryFilter]);

  const featuredEvent = useMemo(() => {
    if (events.length === 0) return null;
    return (
      events.find((e) => e.featured && e.status === 'live') ||
      events.find((e) => e.featured && e.status === 'upcoming') ||
      events.find((e) => e.featured) ||
      events.find((e) => e.status === 'live') ||
      events.find((e) => e.status === 'upcoming') ||
      null
    );
  }, [events]);

  const renderCountdownBadge = (ev: RivalzEventSummary) => {
    if (ev.status === 'live') {
      return (
        <span className="inline-flex items-center gap-1.5 font-mono text-[11px] uppercase tracking-[0.14em] text-emerald-300">
          <Radio className="h-3.5 w-3.5 animate-pulse" />
          Live Event Active
        </span>
      );
    }
    if (ev.status !== 'upcoming' || !ev.startsAtIso) return null;
    const startMs = Date.parse(ev.startsAtIso);
    if (!Number.isFinite(startMs)) return null;
    const delta = startMs - nowMs;
    if (delta <= 0) {
      return (
        <span className="inline-flex items-center gap-1.5 font-mono text-[11px] uppercase tracking-[0.12em] text-amber-300">
          <Clock className="h-3.5 w-3.5" />
          Start Window Reached · Awaiting Official Status
        </span>
      );
    }
    return (
      <span className="inline-flex items-center gap-1.5 font-mono text-[11px] uppercase tracking-[0.12em] text-[#D8B4FE] tabular-nums">
        <Clock className="h-3.5 w-3.5 text-[#A855F7]" />
        Starts in {formatRemainingDuration(delta)}
      </span>
    );
  };

  return (
    <div className="min-h-[100dvh] w-full bg-[#07060A] px-4 pt-[calc(88px+var(--safe-top))] pb-[max(4rem,var(--safe-bottom))] text-[#F5F3F8] sm:px-8 lg:px-12">
      <div className="mx-auto max-w-[1280px] space-y-8">
        {/* Header */}
        <header className="flex flex-col gap-4 border-b border-white/[0.08] pb-6 lg:flex-row lg:items-end lg:justify-between">
          <div className="space-y-2">
            <div className="flex flex-wrap items-center gap-2 font-mono text-[11px] uppercase tracking-[0.2em] text-[#A855F7]">
              <span>Rivalz Nexus</span>
              <span className="text-[#45414F]">·</span>
              <span className="text-[#F2BC45]">Tournaments &amp; Brackets</span>
              <span className="text-[#45414F]">·</span>
              <span className="text-[#8E8B98]">Zone: {localTz}</span>
            </div>
            <h1 className="font-minecraft text-3xl font-bold tracking-[-0.01em] text-white sm:text-5xl">
              Competitive Events
            </h1>
            <p className="max-w-2xl text-sm text-[#9A96A4]">
              Verified tournament schedules, seasonal showdown windows,
              participant rosters, and prize rules sourced strictly from Rivalz
              Core.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <a
              href={OFFICIAL_RIVALZ_CONFIG.discord.initialChannelUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex min-h-[44px] items-center gap-2 border border-[#8429E8]/55 bg-[#8429E8]/15 px-4 py-2 font-mono text-[11px] uppercase tracking-[0.16em] text-white transition-colors hover:bg-[#8429E8]/30"
            >
              <span>Discord Announcements</span>
              <ExternalLink className="h-3.5 w-3.5" />
            </a>
            <button
              type="button"
              onClick={() => void loadEvents(true)}
              className="inline-flex min-h-[44px] items-center gap-2 border border-white/15 bg-[#0A090F] px-4 py-2 font-mono text-[11px] uppercase tracking-[0.16em] text-[#D4D0DE] transition-colors hover:border-white/35 hover:text-white"
            >
              <RefreshCw
                className={`h-3.5 w-3.5 ${status === 'loading' ? 'animate-spin' : ''}`}
              />
              <span>Refresh</span>
            </button>
          </div>
        </header>

        {/* Backend Status / Pending Antigravity Deployment Notice */}
        {isNotFoundEndpoint ? (
          <div className="flex flex-col justify-between gap-6 border border-white/15 bg-[#0A0910] p-6 sm:flex-row sm:items-center sm:p-8">
            <div className="space-y-2">
              <div className="flex items-center gap-2 font-mono text-[11px] uppercase tracking-[0.2em] text-[#F2BC45]">
                <ShieldAlert className="h-4 w-4" />
                <span>Events Feed Pending Backend Deployment</span>
              </div>
              <h2 className="font-display text-xl font-bold text-white">
                Awaiting Antigravity Events Endpoint
              </h2>
              <p className="max-w-2xl text-sm leading-relaxed text-[#A4A0AC]">
                Rivalz Core has not yet enabled the competitive events REST
                endpoints (/api/v1/events). No placeholder tournaments are
                invented. Official schedules continue to post in the authorized
                Discord announcements channel.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-3 shrink-0">
              <button
                type="button"
                onClick={() => navigateWithTransition('/community')}
                className="inline-flex min-h-[44px] items-center gap-2 border border-[#8429E8]/60 bg-[#8429E8]/20 px-4 py-2 font-mono text-[11px] uppercase tracking-[0.16em] text-white transition-colors hover:bg-[#8429E8]/35"
              >
                <span>Open Community Feed</span>
                <ArrowUpRight className="h-3.5 w-3.5" />
              </button>
              <button
                type="button"
                onClick={() => void loadEvents(true)}
                className="inline-flex min-h-[44px] items-center gap-2 border border-white/15 px-4 py-2 font-mono text-[11px] uppercase tracking-[0.16em] text-[#D4D0DE] transition-colors hover:border-white/35 hover:text-white"
              >
                <RefreshCw className="h-3.5 w-3.5" />
                <span>Retry</span>
              </button>
            </div>
          </div>
        ) : (
          <BackendStateNotice
            status={status}
            meta={meta}
            errorMessage={errorMsg}
            onRetry={() => void loadEvents(true)}
            onFixturesToggled={() => void loadEvents(true)}
          />
        )}

        {/* Featured Event Spotlight */}
        {featuredEvent && (
          <section
            aria-label="Featured Competitive Event"
            className="relative overflow-hidden border border-[#8429E8]/45 bg-[#0A0812] p-6 sm:p-8"
          >
            {featuredEvent.bannerImageUrl && (
              <img
                src={featuredEvent.bannerImageUrl}
                alt={featuredEvent.title}
                className="pointer-events-none absolute inset-0 h-full w-full object-cover opacity-20"
              />
            )}
            <div className="relative z-10 grid grid-cols-1 gap-6 lg:grid-cols-12 lg:items-center">
              <div className="space-y-3 lg:col-span-8">
                <div className="flex flex-wrap items-center gap-2.5">
                  <span className="inline-flex items-center gap-1.5 border border-[#F2BC45]/50 bg-[#F2BC45]/10 px-2.5 py-1 font-mono text-[10px] uppercase tracking-[0.18em] text-[#F2BC45]">
                    <Sparkles className="h-3 w-3" />
                    Spotlight Event
                  </span>
                  <span
                    className={`border px-2.5 py-1 font-mono text-[10px] uppercase tracking-[0.16em] ${STATUS_BADGE_STYLE[featuredEvent.status].border} ${STATUS_BADGE_STYLE[featuredEvent.status].bg} ${STATUS_BADGE_STYLE[featuredEvent.status].text}`}
                  >
                    {STATUS_BADGE_STYLE[featuredEvent.status].label}
                  </span>
                  <span className="font-mono text-[10px] uppercase tracking-[0.16em] text-[#A4A0AC]">
                    {featuredEvent.category}
                  </span>
                </div>

                <h2 className="font-display text-2xl font-bold tracking-tight text-white sm:text-4xl">
                  {featuredEvent.title}
                </h2>

                {featuredEvent.summary && (
                  <p className="max-w-2xl text-sm leading-relaxed text-[#C8C4D4]">
                    {featuredEvent.summary}
                  </p>
                )}

                <div className="flex flex-wrap items-center gap-x-6 gap-y-2 pt-1 font-mono text-xs text-[#A4A0AC]">
                  <span className="inline-flex items-center gap-1.5">
                    <Calendar className="h-3.5 w-3.5 text-[#A855F7]" />
                    {formatEventLocalDateTime(
                      featuredEvent.startsAtIso,
                      featuredEvent.timezoneLabel,
                    )}
                  </span>
                  {featuredEvent.locationOrArena && (
                    <span className="inline-flex items-center gap-1.5">
                      <MapPin className="h-3.5 w-3.5 text-[#A855F7]" />
                      {featuredEvent.locationOrArena}
                    </span>
                  )}
                  {featuredEvent.prizeSummary && (
                    <span className="inline-flex items-center gap-1.5 text-[#F2BC45]">
                      <Trophy className="h-3.5 w-3.5" />
                      {featuredEvent.prizeSummary}
                    </span>
                  )}
                </div>

                <div className="pt-1">{renderCountdownBadge(featuredEvent)}</div>
              </div>

              <div className="flex flex-wrap items-center gap-3 lg:col-span-4 lg:justify-end">
                <button
                  type="button"
                  onClick={() =>
                    navigateWithTransition(
                      `/events/${encodeURIComponent(featuredEvent.id)}`,
                    )
                  }
                  className="inline-flex min-h-[44px] items-center gap-2 border border-[#8429E8] bg-[#8429E8]/25 px-5 py-2.5 font-mono text-xs uppercase tracking-[0.16em] text-white transition-colors hover:bg-[#8429E8]/40"
                >
                  <span>Inspect Event</span>
                  <ArrowUpRight className="h-4 w-4" />
                </button>
              </div>
            </div>
          </section>
        )}

        {/* Filter Controls */}
        {(status === 'ready' || status === 'stale') && (
          <div className="flex flex-col gap-4 border-b border-white/[0.08] pb-4 lg:flex-row lg:items-center lg:justify-between">
            <div
              role="tablist"
              aria-label="Filter events by status"
              className="flex flex-wrap items-center gap-1.5"
            >
              {STATUS_TABS.map((tab) => {
                const active = filter === tab.id;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    role="tab"
                    aria-selected={active}
                    onClick={() => setFilter(tab.id)}
                    className={`inline-flex min-h-[44px] items-center gap-2 border px-3.5 py-2 font-mono text-[11px] uppercase tracking-[0.15em] transition-colors ${
                      active
                        ? 'border-[#8429E8] bg-[#8429E8]/18 text-white'
                        : 'border-white/12 bg-transparent text-[#8E8B98] hover:border-white/30 hover:text-white'
                    }`}
                  >
                    <span>{tab.label}</span>
                    <span className="text-[10px] text-[#726E7C] tabular-nums">
                      {countsByStatus[tab.id]}
                    </span>
                  </button>
                );
              })}
            </div>

            {categories.length > 2 && (
              <div className="flex flex-wrap items-center gap-2">
                <span className="font-mono text-[10px] uppercase tracking-[0.18em] text-[#726E7C]">
                  Format:
                </span>
                {categories.map((cat) => (
                  <button
                    key={cat}
                    type="button"
                    onClick={() => setCategoryFilter(cat)}
                    className={`min-h-[38px] border px-3 py-1 font-mono text-[10px] uppercase tracking-[0.14em] transition-colors ${
                      categoryFilter === cat
                        ? 'border-[#F2BC45]/60 bg-[#F2BC45]/12 text-[#F2BC45]'
                        : 'border-white/10 text-[#8E8B98] hover:text-white'
                    }`}
                  >
                    {cat === 'all' ? 'All Categories' : cat}
                  </button>
                ))}
              </div>
            )}
          </div>
        )}

        {/* Events Grid / Honest Empty State */}
        {(status === 'ready' || status === 'stale') &&
          (filteredEvents.length === 0 ? (
            <div className="border border-white/10 bg-[#050408] p-12 text-center space-y-2">
              <p className="font-mono text-xs uppercase tracking-[0.18em] text-[#A4A0AC]">
                {events.length === 0
                  ? '0 Competitive Events Scheduled on Rivalz Core'
                  : 'No Events Match the Active Filter'}
              </p>
              <p className="text-xs text-[#726E7C]">
                {events.length === 0
                  ? 'Scheduled tournaments and seasonal events synced from Rivalz Core will appear here automatically.'
                  : 'Reset status or category filters above to inspect other recorded events.'}
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-1 gap-5 md:grid-cols-2">
              {filteredEvents.map((ev) => {
                const badge = STATUS_BADGE_STYLE[ev.status];
                const discordHref = sanitizeSafeExternalUrl(
                  ev.discordAnnouncementUrl,
                );
                return (
                  <article
                    key={ev.id}
                    className="flex flex-col justify-between gap-5 border border-white/10 bg-[#050408] p-5 transition-colors hover:border-[#8429E8]/55"
                  >
                    <div className="space-y-3">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span
                          className={`border px-2.5 py-0.5 font-mono text-[10px] uppercase tracking-[0.16em] ${badge.border} ${badge.bg} ${badge.text}`}
                        >
                          {badge.label}
                        </span>
                        <span className="font-mono text-[10px] uppercase tracking-[0.16em] text-[#8E8B98]">
                          {ev.category}
                          {ev.formatLabel ? ` · ${ev.formatLabel}` : ''}
                        </span>
                      </div>

                      <h3 className="font-display text-xl font-bold tracking-tight text-white">
                        {ev.title}
                      </h3>

                      {ev.summary && (
                        <p className="line-clamp-3 text-sm leading-relaxed text-[#9A96A4]">
                          {ev.summary}
                        </p>
                      )}

                      <dl className="grid grid-cols-1 gap-2 border-t border-white/[0.06] pt-3 font-mono text-xs text-[#A4A0AC] sm:grid-cols-2">
                        <div className="flex items-center gap-1.5">
                          <Calendar className="h-3.5 w-3.5 shrink-0 text-[#A855F7]" />
                          <span className="truncate">
                            {formatEventLocalDateTime(
                              ev.startsAtIso,
                              ev.timezoneLabel,
                            )}
                          </span>
                        </div>
                        {ev.locationOrArena && (
                          <div className="flex items-center gap-1.5">
                            <MapPin className="h-3.5 w-3.5 shrink-0 text-[#A855F7]" />
                            <span className="truncate">{ev.locationOrArena}</span>
                          </div>
                        )}
                        {ev.participantCount !== null && (
                          <div className="flex items-center gap-1.5 tabular-nums">
                            <Users className="h-3.5 w-3.5 shrink-0 text-[#A855F7]" />
                            <span>
                              {ev.participantCount}
                              {ev.maxParticipants !== null
                                ? ` / ${ev.maxParticipants}`
                                : ''}{' '}
                              Registered
                            </span>
                          </div>
                        )}
                        {ev.prizeSummary && (
                          <div className="flex items-center gap-1.5 text-[#F2BC45]">
                            <Trophy className="h-3.5 w-3.5 shrink-0" />
                            <span className="truncate">{ev.prizeSummary}</span>
                          </div>
                        )}
                      </dl>

                      <div>{renderCountdownBadge(ev)}</div>
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-2.5 border-t border-white/[0.08] pt-4">
                      <button
                        type="button"
                        onClick={() =>
                          navigateWithTransition(
                            `/events/${encodeURIComponent(ev.id)}`,
                          )
                        }
                        className="inline-flex min-h-[44px] items-center gap-2 border border-[#8429E8]/55 bg-[#8429E8]/15 px-4 py-2 font-mono text-[11px] uppercase tracking-[0.15em] text-white transition-colors hover:bg-[#8429E8]/35"
                      >
                        <span>View Details</span>
                        <ArrowUpRight className="h-3.5 w-3.5" />
                      </button>

                      {discordHref && (
                        <a
                          href={discordHref}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex min-h-[44px] items-center gap-1.5 border border-white/12 px-3.5 py-2 font-mono text-[11px] uppercase tracking-[0.14em] text-[#C8C4D4] transition-colors hover:border-white/35 hover:text-white"
                        >
                          <span>Discord</span>
                          <ExternalLink className="h-3 w-3" />
                        </a>
                      )}
                    </div>
                  </article>
                );
              })}
            </div>
          ))}
      </div>
    </div>
  );
};
