import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Activity,
  ArrowUpRight,
  Calendar,
  GitCompare,
  MessageSquare,
  Pause,
  Play,
  Radio,
  Server,
  ShieldAlert,
  Swords,
  Trash2,
  Trophy,
  Users,
} from 'lucide-react';
import { rivalzWsClient, type WsConnectionState } from '../services/rivalzWsClient';
import { rivalzApiClient } from '../services/rivalzApiClient';
import { useRouteTransition } from '../engine/transitions/TransitionContext';
import { useAudio } from '../engine/audio/AudioContext';
import type {
  GlobalActivityItem,
  LiveServerTelemetry,
  RivalzWsEvent,
} from '../types/rivalzCore';
import {
  formatNullableNumber,
  sanitizeDisplayText,
} from '../utils/security';

type FeedCategory = 'all' | 'combat' | 'elo' | 'players' | 'teams' | 'server';

interface LiveFeedEntry {
  id: string;
  revision: number;
  category: Exclude<FeedCategory, 'all'>;
  eventType: string;
  title: string;
  detail: string;
  accentHex: string;
  timestampIso: string;
  targetPath: string | null;
  targetLabel: string | null;
}

const MAX_FEED_ITEMS = 120;

const CATEGORY_FILTERS: Array<{
  id: FeedCategory;
  label: string;
}> = [
  { id: 'all', label: 'All Events' },
  { id: 'combat', label: 'Combat' },
  { id: 'elo', label: 'ELO & Ranks' },
  { id: 'players', label: 'Players' },
  { id: 'teams', label: 'Teams' },
  { id: 'server', label: 'Server' },
];

function formatClock(iso: string): string {
  const ts = Date.parse(iso);
  if (!Number.isFinite(ts)) return '—';
  try {
    return new Date(ts).toLocaleTimeString([], {
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
    });
  } catch {
    return '—';
  }
}

function mapRestActivityToEntry(item: GlobalActivityItem): LiveFeedEntry {
  return {
    id: item.id,
    revision: item.revision,
    category: item.category,
    eventType: item.eventType,
    title: item.title,
    detail: item.detail,
    accentHex: item.accentHex,
    timestampIso: item.timestampIso,
    targetPath:
      item.targetPath ||
      (item.actorUuid
        ? `/players/${encodeURIComponent(item.actorUuid)}`
        : null),
    targetLabel: item.targetLabel || (item.actorUuid ? 'Player Profile' : null),
  };
}

function mapWsEventToEntry(
  ev: RivalzWsEvent,
  seq: number,
): LiveFeedEntry | null {
  const nowIso = new Date().toISOString();

  switch (ev.type) {
    case 'WELCOME':
    case 'hello':
    case 'discord_message_updated':
    case 'discord_message_deleted':
    case 'discord_channel_updated':
    case 'discord_pins_updated':
      return null;

    case 'discord_message_created': {
      const m = ev.payload;
      return {
        id: `disc-${m.id}`,
        revision: ev.revision,
        category: 'players',
        eventType: ev.type,
        title: `Discord Announcement — ${sanitizeDisplayText(m.author.displayName, 'Staff', 40)}`,
        detail: sanitizeDisplayText(
          m.content || m.embeds[0]?.title || 'New post synced in Discord mirror',
          'Discord post synced',
          120,
        ),
        accentHex: '#A855F7',
        timestampIso: m.createdAtIso || nowIso,
        targetPath: `/community?channel=${encodeURIComponent(m.channelId)}`,
        targetLabel: 'Open Community',
      };
    }

    case 'event_created':
    case 'event_updated': {
      const e = ev.payload;
      return {
        id: `ce-${e.id}-${ev.revision}`,
        revision: ev.revision,
        category: 'server',
        eventType: ev.type,
        title: `${ev.type === 'event_created' ? 'Event Scheduled' : 'Event Updated'} — ${sanitizeDisplayText(e.title, 'Competitive Event', 60)}`,
        detail: `${sanitizeDisplayText(e.status, 'upcoming', 16).toUpperCase()} · ${sanitizeDisplayText(e.category, 'Tournament', 32)}`,
        accentHex: '#F2BC45',
        timestampIso: e.updatedAtIso || e.startsAtIso || nowIso,
        targetPath: `/events/${encodeURIComponent(e.id)}`,
        targetLabel: 'Inspect Event',
      };
    }

    case 'encounter_recorded': {
      const p = ev.payload;
      const oppName = p.opponentUsername
        ? sanitizeDisplayText(p.opponentUsername, 'Opponent', 40)
        : 'Recorded Opponent';
      const weapon = p.finalWeaponName
        ? sanitizeDisplayText(p.finalWeaponName, '', 40)
        : null;
      const outcomeLabel =
        p.outcome === 'victory'
          ? 'Victory'
          : p.outcome === 'defeat'
            ? 'Defeat'
            : 'Draw';
      const deltaStr =
        typeof p.playerEloDelta === 'number' && Number.isFinite(p.playerEloDelta)
          ? ` · ${p.playerEloDelta > 0 ? `+${p.playerEloDelta}` : p.playerEloDelta} ELO`
          : '';
      return {
        id: `ev-${ev.revision}-${seq}`,
        revision: ev.revision,
        category: 'combat',
        eventType: ev.type,
        title: `Encounter Recorded — ${outcomeLabel} vs ${oppName}`,
        detail: `${p.rated ? 'Rated Match' : 'Unrated Encounter'}${weapon ? ` · ${weapon}` : ''}${deltaStr}`,
        accentHex: '#F43F5E',
        timestampIso: p.occurredAtIso || nowIso,
        targetPath: p.opponentUuid
          ? `/players/${encodeURIComponent(p.opponentUuid)}`
          : '/leaderboards',
        targetLabel: p.opponentUuid ? 'Inspect Opponent' : 'Standings',
      };
    }

    case 'elo_update': {
      const p = ev.payload;
      const sign = p.delta > 0 ? `+${p.delta}` : `${p.delta}`;
      const divName = p.division?.name
        ? sanitizeDisplayText(p.division.name, '', 40)
        : null;
      return {
        id: `ev-${ev.revision}-${seq}`,
        revision: ev.revision,
        category: 'elo',
        eventType: ev.type,
        title: `Player ELO Updated (${sign}) → ${formatNullableNumber(p.newElo)}`,
        detail: `UUID ${sanitizeDisplayText(p.uuid, 'unknown', 36)}${divName ? ` · ${divName}` : ''}`,
        accentHex: p.delta >= 0 ? '#10B981' : '#F43F5E',
        timestampIso: nowIso,
        targetPath: `/players/${encodeURIComponent(p.uuid)}`,
        targetLabel: 'Player Profile',
      };
    }

    case 'ranked_update': {
      const p = ev.payload;
      const name = sanitizeDisplayText(p.username || p.uuid, 'Player', 40);
      const fromText = p.fromPosition ? `#${p.fromPosition}` : 'Unranked';
      const toText = p.toPosition > 0 ? `#${p.toPosition}` : 'Unranked';
      return {
        id: `ev-${ev.revision}-${seq}`,
        revision: ev.revision,
        category: 'elo',
        eventType: ev.type,
        title: `Ranked Hierarchy Shift — ${name} (${fromText} → ${toText})`,
        detail: 'RankedSMPX authoritative hierarchy assignment',
        accentHex: '#F2BC45',
        timestampIso: nowIso,
        targetPath: `/players/${encodeURIComponent(p.uuid)}`,
        targetLabel: 'Inspect Rank',
      };
    }

    case 'team_elo_update': {
      const p = ev.payload;
      const sign = p.delta > 0 ? `+${p.delta}` : `${p.delta}`;
      const divName = p.division?.name
        ? sanitizeDisplayText(p.division.name, '', 40)
        : null;
      return {
        id: `ev-${ev.revision}-${seq}`,
        revision: ev.revision,
        category: 'teams',
        eventType: ev.type,
        title: `Team ELO Updated (${sign}) → ${formatNullableNumber(p.newTeamElo)}`,
        detail: `Team ${sanitizeDisplayText(p.teamId, 'unknown', 40)}${divName ? ` · ${divName}` : ''}`,
        accentHex: '#A855F7',
        timestampIso: nowIso,
        targetPath: `/teams/${encodeURIComponent(p.teamId)}`,
        targetLabel: 'Team Profile',
      };
    }

    case 'team_membership': {
      const p = ev.payload;
      return {
        id: `ev-${ev.revision}-${seq}`,
        revision: ev.revision,
        category: 'teams',
        eventType: ev.type,
        title: `Roster Change — ${sanitizeDisplayText(p.action, 'Update', 24)}`,
        detail: `Team ${sanitizeDisplayText(p.teamId, 'unknown', 36)} · Player ${sanitizeDisplayText(p.uuid, 'unknown', 36)}`,
        accentHex: '#A855F7',
        timestampIso: nowIso,
        targetPath: `/teams/${encodeURIComponent(p.teamId)}`,
        targetLabel: 'View Roster',
      };
    }

    case 'player_presence': {
      const p = ev.payload;
      const name = sanitizeDisplayText(p.username || p.uuid, 'Player', 40);
      return {
        id: `ev-${ev.revision}-${seq}`,
        revision: ev.revision,
        category: 'players',
        eventType: ev.type,
        title: `${name} is now ${p.online ? 'Online' : 'Offline'}`,
        detail: p.online
          ? 'Connected to play.rivalzsmp.fun'
          : `Last seen ${formatClock(p.lastSeenIso)}`,
        accentHex: p.online ? '#10B981' : '#726E7C',
        timestampIso: p.lastSeenIso || nowIso,
        targetPath: `/players/${encodeURIComponent(p.uuid)}`,
        targetLabel: 'Player Profile',
      };
    }

    case 'stats_update': {
      const p = ev.payload;
      const sampleKeys = p.statKeys
        .slice(0, 3)
        .map((k) => sanitizeDisplayText(k, '', 40))
        .filter(Boolean)
        .join(', ');
      return {
        id: `ev-${ev.revision}-${seq}`,
        revision: ev.revision,
        category: 'players',
        eventType: ev.type,
        title: `Statistics Synced (${p.statKeys.length} keys)`,
        detail: `Player ${sanitizeDisplayText(p.uuid, 'unknown', 36)}${sampleKeys ? ` · ${sampleKeys}` : ''}`,
        accentHex: '#60A5FA',
        timestampIso: nowIso,
        targetPath: `/players/${encodeURIComponent(p.uuid)}`,
        targetLabel: 'Inspect Stats',
      };
    }

    case 'server_status': {
      const p = ev.payload;
      return {
        id: `ev-${ev.revision}-${seq}`,
        revision: ev.revision,
        category: 'server',
        eventType: ev.type,
        title: `Node ${p.online ? 'Online' : 'Offline'} · ${formatNullableNumber(p.playersOnline)}/${formatNullableNumber(p.playersMax)} Players`,
        detail: `TPS ${formatNullableNumber(p.tps, 2)} · MSPT ${formatNullableNumber(p.mspt, 1)}ms · Freshness ${sanitizeDisplayText(p.freshness, 'Unknown', 16)}`,
        accentHex: p.online ? '#10B981' : '#F43F5E',
        timestampIso: p.lastHeartbeatAt || p.lastSyncIso || nowIso,
        targetPath: '/status',
        targetLabel: 'Diagnostics',
      };
    }

    case 'revision_gap':
      return {
        id: `ev-${ev.revision}-${seq}`,
        revision: ev.revision,
        category: 'server',
        eventType: ev.type,
        title: `Revision Sequence Reconciled (#${ev.revision})`,
        detail: `Expected revision #${ev.expectedRevision}; client cache invalidated for clean sync`,
        accentHex: '#F59E0B',
        timestampIso: nowIso,
        targetPath: '/status',
        targetLabel: 'Server Status',
      };
  }
}

export const ActivityCenterPage: React.FC = () => {
  const { navigateWithTransition } = useRouteTransition();
  const { playSfx } = useAudio();

  const [wsState, setWsState] = useState<WsConnectionState>('disconnected');
  const [revision, setRevision] = useState<number>(0);
  const [filter, setFilter] = useState<FeedCategory>('all');
  const [paused, setPaused] = useState<boolean>(false);
  const [events, setEvents] = useState<LiveFeedEntry[]>([]);
  const [historyRestAvailable, setHistoryRestAvailable] = useState<
    boolean | null
  >(null);
  const [nodeTelemetry, setNodeTelemetry] = useState<LiveServerTelemetry | null>(
    null,
  );
  const pausedRef = useRef<boolean>(false);
  const seqRef = useRef<number>(0);

  useEffect(() => {
    pausedRef.current = paused;
  }, [paused]);

  useEffect(() => {
    const ctrl = new AbortController();

    void Promise.all([
      rivalzApiClient.getServerStatus(ctrl.signal),
      rivalzApiClient.getGlobalActivity('all', 50, 0, ctrl.signal),
    ]).then(([statusRes, activityRes]) => {
      if (ctrl.signal.aborted) return;
      if (statusRes.ok && statusRes.data) {
        setNodeTelemetry(statusRes.data);
      }
      if (activityRes.ok && activityRes.data) {
        setHistoryRestAvailable(true);
        const mapped = activityRes.data.map(mapRestActivityToEntry);
        setEvents((prev) => {
          const seen = new Set(prev.map((e) => e.id));
          const merged = [...prev, ...mapped.filter((m) => !seen.has(m.id))];
          merged.sort(
            (a, b) => Date.parse(b.timestampIso) - Date.parse(a.timestampIso),
          );
          return merged.slice(0, MAX_FEED_ITEMS);
        });
      } else {
        setHistoryRestAvailable(false);
      }
    });

    const unsubState = rivalzWsClient.subscribeState((state, rev) => {
      setWsState(state);
      setRevision(rev);
    });

    const unsubEvents = rivalzWsClient.subscribeEvents((ev) => {
      if (ev.type === 'server_status') {
        setNodeTelemetry(ev.payload);
      }
      if (pausedRef.current) return;
      seqRef.current += 1;
      const entry = mapWsEventToEntry(ev, seqRef.current);
      if (!entry) return;
      setEvents((prev) => {
        if (prev.some((p) => p.id === entry.id)) return prev;
        return [entry, ...prev].slice(0, MAX_FEED_ITEMS);
      });
    });

    return () => {
      ctrl.abort();
      unsubState();
      unsubEvents();
    };
  }, []);

  const filteredEvents = useMemo(() => {
    if (filter === 'all') return events;
    return events.filter((e) => e.category === filter);
  }, [events, filter]);

  const countsByCategory = useMemo(() => {
    const counts: Record<FeedCategory, number> = {
      all: events.length,
      combat: 0,
      elo: 0,
      players: 0,
      teams: 0,
      server: 0,
    };
    for (const item of events) {
      counts[item.category] += 1;
    }
    return counts;
  }, [events]);

  const renderEventIcon = (item: LiveFeedEntry) => {
    if (item.eventType === 'discord_message_created') {
      return <MessageSquare className="h-4 w-4 text-[#A855F7]" />;
    }
    if (item.eventType === 'event_created' || item.eventType === 'event_updated') {
      return <Calendar className="h-4 w-4 text-[#F2BC45]" />;
    }
    switch (item.category) {
      case 'combat':
        return <Swords className="h-4 w-4 text-rose-400" />;
      case 'elo':
        return <Trophy className="h-4 w-4 text-[#F2BC45]" />;
      case 'teams':
        return <Users className="h-4 w-4 text-[#A855F7]" />;
      case 'players':
        return <Activity className="h-4 w-4 text-emerald-400" />;
      case 'server':
        return <Server className="h-4 w-4 text-amber-400" />;
    }
  };

  return (
    <div className="min-h-[100dvh] w-full bg-[#000000] px-4 pt-[calc(88px+var(--safe-top))] pb-[max(4rem,var(--safe-bottom))] text-[#F4F2F7] sm:px-8 md:px-12">
      <div className="mx-auto max-w-[1280px] space-y-8">
        {/* Header */}
        <header className="flex flex-col gap-6 border-b border-white/[0.1] pb-6 lg:flex-row lg:items-end lg:justify-between">
          <div className="space-y-2">
            <div className="flex flex-wrap items-center gap-3 font-mono text-[10px] uppercase tracking-[0.22em] text-[#A855F7]">
              <span>Rivalz Core · Live Telemetry Stream</span>
              <span className="text-[#45414F]">·</span>
              <span className="inline-flex items-center gap-1.5 text-white">
                <Radio
                  className={`h-3 w-3 ${
                    wsState === 'connected'
                      ? 'text-emerald-400'
                      : wsState === 'reconnecting' || wsState === 'connecting'
                        ? 'text-amber-400'
                        : wsState === 'fixture_simulated'
                          ? 'text-[#A855F7]'
                          : 'text-rose-400'
                  }`}
                />
                {wsState === 'connected'
                  ? 'WebSocket Live'
                  : wsState === 'connecting'
                    ? 'Connecting'
                    : wsState === 'reconnecting'
                      ? 'Reconnecting'
                      : wsState === 'fixture_simulated'
                        ? 'Dev Fixtures'
                        : 'Disconnected'}
              </span>
              {revision > 0 && (
                <>
                  <span className="text-[#45414F]">·</span>
                  <span className="tabular-nums text-[#8E8B98]">
                    Rev #{revision}
                  </span>
                </>
              )}
            </div>
            <h1 className="font-minecraft text-3xl font-bold tracking-[-0.01em] text-white sm:text-5xl">
              Live Activity Center
            </h1>
            <p className="max-w-2xl text-sm text-[#9A96A4]">
              Real-time event monitor subscribed directly to Rivalz Core
              WebSocket broadcasts and activity history for player presence, ELO
              transitions, RankedSMPX shifts, team updates, and combat
              encounters.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <button
              type="button"
              onClick={() => {
                playSfx('click');
                setPaused((p) => !p);
              }}
              className="inline-flex min-h-[44px] items-center gap-2 border border-white/20 bg-white/[0.03] px-4 py-2 font-mono text-[11px] uppercase tracking-[0.16em] text-white transition-colors hover:border-[#8429E8]"
            >
              {paused ? (
                <>
                  <Play className="h-3.5 w-3.5 text-emerald-400" />
                  <span>Resume Feed</span>
                </>
              ) : (
                <>
                  <Pause className="h-3.5 w-3.5 text-[#A855F7]" />
                  <span>Pause Feed</span>
                </>
              )}
            </button>

            <button
              type="button"
              onClick={() => {
                playSfx('click');
                setEvents([]);
              }}
              disabled={events.length === 0}
              className="inline-flex min-h-[44px] items-center gap-2 border border-white/15 px-4 py-2 font-mono text-[11px] uppercase tracking-[0.16em] text-[#C8C4D0] transition-colors hover:border-white/35 hover:text-white disabled:opacity-35"
            >
              <Trash2 className="h-3.5 w-3.5" />
              <span>Clear</span>
            </button>

            <button
              type="button"
              onClick={() => {
                playSfx('click');
                navigateWithTransition('/compare');
              }}
              className="inline-flex min-h-[44px] items-center gap-2 border border-[#8429E8]/60 bg-[#8429E8]/15 px-4 py-2 font-mono text-[11px] uppercase tracking-[0.16em] text-white transition-colors hover:bg-[#8429E8]/30"
            >
              <GitCompare className="h-3.5 w-3.5 text-[#A855F7]" />
              <span>Compare</span>
            </button>
          </div>
        </header>

        {/* Live Node Summary Strip */}
        <section
          aria-label="Live server summary"
          className="grid grid-cols-2 gap-px border border-white/[0.1] bg-white/[0.08] sm:grid-cols-4"
        >
          <div className="bg-[#060509] p-4">
            <div className="font-mono text-[10px] uppercase tracking-[0.18em] text-[#726E7C]">
              Server Node
            </div>
            <div className="mt-1.5 font-mono text-base font-bold text-white tabular-nums">
              {nodeTelemetry
                ? nodeTelemetry.online
                  ? 'ONLINE'
                  : 'OFFLINE'
                : '—'}
            </div>
          </div>
          <div className="bg-[#060509] p-4">
            <div className="font-mono text-[10px] uppercase tracking-[0.18em] text-[#726E7C]">
              Active Players
            </div>
            <div className="mt-1.5 font-mono text-base font-bold text-white tabular-nums">
              {nodeTelemetry
                ? `${formatNullableNumber(nodeTelemetry.playersOnline)} / ${formatNullableNumber(nodeTelemetry.playersMax)}`
                : '—'}
            </div>
          </div>
          <div className="bg-[#060509] p-4">
            <div className="font-mono text-[10px] uppercase tracking-[0.18em] text-[#726E7C]">
              Tick Rate (TPS)
            </div>
            <div className="mt-1.5 font-mono text-base font-bold text-white tabular-nums">
              {nodeTelemetry ? formatNullableNumber(nodeTelemetry.tps, 2) : '—'}
            </div>
          </div>
          <div className="bg-[#060509] p-4">
            <div className="font-mono text-[10px] uppercase tracking-[0.18em] text-[#726E7C]">
              Observed Events
            </div>
            <div className="mt-1.5 font-mono text-base font-bold text-[#A855F7] tabular-nums">
              {events.length}
            </div>
          </div>
        </section>

        {/* Category Filter Tabs */}
        <nav
          aria-label="Activity event filters"
          className="flex flex-wrap items-center gap-2 border-b border-white/[0.1] pb-4"
        >
          {CATEGORY_FILTERS.map((tab) => {
            const active = filter === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => {
                  playSfx('click');
                  setFilter(tab.id);
                }}
                aria-pressed={active}
                className={`inline-flex min-h-[44px] items-center gap-2 border px-4 py-2 font-mono text-[11px] uppercase tracking-[0.16em] transition-colors ${
                  active
                    ? 'border-[#8429E8] bg-[#8429E8]/18 text-white'
                    : 'border-white/[0.12] bg-transparent text-[#8E8B98] hover:border-white/30 hover:text-white'
                }`}
              >
                <span>{tab.label}</span>
                <span className="text-[10px] text-[#726E7C] tabular-nums">
                  {countsByCategory[tab.id]}
                </span>
              </button>
            );
          })}
        </nav>

        {/* Honest Real-Time Boundary Notice (shown only when REST history is pending Antigravity deployment) */}
        {historyRestAvailable === false && (
          <div className="flex items-start gap-3 border border-white/[0.1] bg-[#08070B] px-4 py-3.5 text-xs text-[#A4A0AC]">
            <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0 text-[#A855F7]" />
            <p className="leading-relaxed">
              Historical global activity REST (/api/v1/activity) is awaiting
              deployment on Antigravity. Events below strictly reflect verified
              Rivalz Core WebSocket broadcasts received during this session.
            </p>
          </div>
        )}

        {/* Live Event Feed */}
        {filteredEvents.length === 0 ? (
          <div className="flex flex-col items-start justify-between gap-6 border border-white/[0.1] bg-[#050408] p-8 sm:flex-row sm:items-center">
            <div className="space-y-2">
              <div className="font-mono text-[10px] uppercase tracking-[0.2em] text-[#A855F7]">
                {paused ? 'Stream Paused' : 'Listening on WebSocket Channel'}
              </div>
              <h2 className="font-display text-xl font-bold text-white">
                {events.length === 0
                  ? 'Awaiting Live Server Events'
                  : 'No Events Match Active Filter'}
              </h2>
              <p className="max-w-xl text-sm text-[#8E8B98]">
                {events.length === 0
                  ? 'Verified broadcasts will appear here in real time as players join, complete matches, shift ranked positions, or update team ratings.'
                  : 'Switch back to All Events or clear the active category filter to inspect captured session telemetry.'}
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-3">
              <button
                type="button"
                onClick={() => navigateWithTransition('/leaderboards')}
                className="inline-flex min-h-[44px] items-center gap-2 border border-white/20 px-4 py-2 font-mono text-[11px] uppercase tracking-[0.16em] text-white transition-colors hover:border-[#8429E8]"
              >
                <span>Leaderboards</span>
                <ArrowUpRight className="h-3.5 w-3.5 text-[#A855F7]" />
              </button>
              <button
                type="button"
                onClick={() => navigateWithTransition('/status')}
                className="inline-flex min-h-[44px] items-center gap-2 border border-white/15 px-4 py-2 font-mono text-[11px] uppercase tracking-[0.16em] text-[#C8C4D0] transition-colors hover:border-white/35 hover:text-white"
              >
                <span>Node Diagnostics</span>
              </button>
            </div>
          </div>
        ) : (
          <ul className="divide-y divide-white/[0.08] border border-white/[0.1] bg-[#050408]">
            {filteredEvents.map((item) => (
              <li
                key={item.id}
                className="flex flex-col gap-3 px-4 py-4 transition-colors hover:bg-white/[0.02] sm:flex-row sm:items-center sm:justify-between sm:px-6"
              >
                <div className="flex min-w-0 items-start gap-3.5">
                  <div
                    className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center border border-white/[0.1] bg-black"
                    style={{ borderLeftColor: item.accentHex, borderLeftWidth: 2 }}
                  >
                    {renderEventIcon(item)}
                  </div>
                  <div className="min-w-0 space-y-1">
                    <div className="flex flex-wrap items-center gap-2 font-mono text-[10px] uppercase tracking-[0.16em] text-[#726E7C] tabular-nums">
                      <span>{formatClock(item.timestampIso)}</span>
                      <span>·</span>
                      <span style={{ color: item.accentHex }}>
                        {item.eventType}
                      </span>
                      <span>·</span>
                      <span>Rev #{item.revision}</span>
                    </div>
                    <h3 className="truncate font-display text-sm font-semibold text-white sm:text-base">
                      {item.title}
                    </h3>
                    <p className="truncate font-mono text-xs text-[#9A96A4]">
                      {item.detail}
                    </p>
                  </div>
                </div>

                {item.targetPath && (
                  <button
                    type="button"
                    onClick={() => {
                      playSfx('click');
                      navigateWithTransition(item.targetPath!);
                    }}
                    className="inline-flex min-h-[44px] shrink-0 items-center gap-1.5 self-start border border-white/15 px-3.5 py-2 font-mono text-[10px] uppercase tracking-[0.16em] text-[#D5D1DF] transition-colors hover:border-[#8429E8] hover:text-white sm:self-center"
                  >
                    <span>{item.targetLabel || 'Inspect'}</span>
                    <ArrowUpRight className="h-3.5 w-3.5 text-[#A855F7]" />
                  </button>
                )}
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
};
