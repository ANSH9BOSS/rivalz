import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { useParams } from 'react-router-dom';
import {
  ArrowLeft,
  ArrowUpRight,
  Calendar,
  Check,
  Clock,
  Copy,
  ExternalLink,
  MapPin,
  Radio,
  RefreshCw,
  ShieldCheck,
  Trophy,
  Users,
} from 'lucide-react';
import type {
  ApiMeta,
  RivalzEventDetail,
  RivalzEventStatus,
} from '../types/rivalzCore';
import { OFFICIAL_RIVALZ_CONFIG } from '../config/officialConfig';
import { rivalzApiClient } from '../services/rivalzApiClient';
import { rivalzWsClient } from '../services/rivalzWsClient';
import { useRouteTransition } from '../engine/transitions/TransitionContext';
import { setRouteSeo } from '../utils/seo';
import {
  formatIsoDateTime,
  sanitizeIdentifier,
  sanitizeSafeExternalUrl,
} from '../utils/security';
import { BackendStateNotice } from '../components/common/BackendStateNotice';

const STATUS_STYLE: Record<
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

function formatLocalizedDate(
  iso: string | null,
  backendTzLabel: string | null,
): string {
  if (!iso) return 'TBA';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return 'TBA';
  try {
    const str = new Intl.DateTimeFormat(undefined, {
      weekday: 'short',
      month: 'short',
      day: 'numeric',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
      timeZoneName: 'short',
    }).format(d);
    return backendTzLabel ? `${str} (${backendTzLabel})` : str;
  } catch {
    return formatIsoDateTime(iso);
  }
}

function formatCountdown(ms: number): string {
  const sec = Math.max(0, Math.floor(ms / 1000));
  const d = Math.floor(sec / 86400);
  const h = Math.floor((sec % 86400) / 3600);
  const m = Math.floor((sec % 3600) / 60);
  const s = sec % 60;
  if (d > 0) return `${d}d ${h}h ${m}m ${s}s`;
  if (h > 0) return `${h}h ${m}m ${s}s`;
  return `${m}m ${s}s`;
}

export const EventDetailPage: React.FC = () => {
  const { eventId: rawEventId } = useParams();
  const cleanEventId = sanitizeIdentifier(rawEventId || '');
  const { navigateWithTransition } = useRouteTransition();

  const [event, setEvent] = useState<RivalzEventDetail | null>(null);
  const [meta, setMeta] = useState<ApiMeta | null>(null);
  const [status, setStatus] = useState<
    'loading' | 'ready' | 'stale' | 'not_found' | 'unavailable'
  >('loading');
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [copiedShare, setCopiedShare] = useState(false);
  const [nowMs, setNowMs] = useState(() => Date.now());

  useEffect(() => {
    const t = window.setInterval(() => setNowMs(Date.now()), 1000);
    return () => window.clearInterval(t);
  }, []);

  const loadDetail = useCallback(
    async (bypassCache = false, signal?: AbortSignal) => {
      if (!cleanEventId) {
        setStatus('not_found');
        setErrorMsg('Invalid competitive event identifier.');
        return;
      }
      setStatus('loading');
      setErrorMsg(null);
      const res = await rivalzApiClient.getEventDetail(
        cleanEventId,
        signal,
        bypassCache,
      );
      if (signal?.aborted) return;
      setMeta(res.meta);
      if (res.ok && res.data) {
        setEvent(res.data);
        setStatus(res.status === 'stale' ? 'stale' : 'ready');
        setErrorMsg(res.errorMessage);
      } else {
        setEvent(null);
        setStatus(res.status === 'not_found' ? 'not_found' : 'unavailable');
        setErrorMsg(res.errorMessage);
      }
    },
    [cleanEventId],
  );

  useEffect(() => {
    const ctrl = new AbortController();
    void loadDetail(false, ctrl.signal);
    return () => ctrl.abort();
  }, [loadDetail]);

  useEffect(() => {
    if (!cleanEventId) return;
    const unsub = rivalzWsClient.subscribeEvents((ev) => {
      if (
        ev.type === 'event_updated' &&
        (ev.payload.id === cleanEventId || ev.payload.slug === cleanEventId)
      ) {
        rivalzApiClient.invalidateCache(`events:detail:${cleanEventId}`);
        setEvent((prev) => (prev ? { ...prev, ...ev.payload } : prev));
      }
    });
    return () => unsub();
  }, [cleanEventId]);

  useEffect(() => {
    setRouteSeo({
      title: event
        ? `${event.title} — Rivalz Events`
        : 'Competitive Event — RivalzSmp',
      description:
        event?.summary ||
        'Verified Rivalz SMP competitive event details, format, schedule, and participant roster.',
      canonicalPath: cleanEventId ? `/events/${cleanEventId}` : '/events',
    });
  }, [event, cleanEventId]);

  const shareEventLink = async () => {
    const url = `${OFFICIAL_RIVALZ_CONFIG.websiteUrl}/events/${encodeURIComponent(
      cleanEventId,
    )}`;
    try {
      if (navigator.clipboard && navigator.clipboard.writeText) {
        await navigator.clipboard.writeText(url);
      } else {
        const textarea = document.createElement('textarea');
        textarea.value = url;
        textarea.setAttribute('readonly', 'true');
        textarea.style.position = 'fixed';
        textarea.style.opacity = '0';
        document.body.appendChild(textarea);
        textarea.select();
        document.execCommand('copy');
        document.body.removeChild(textarea);
      }
      setCopiedShare(true);
      window.setTimeout(() => setCopiedShare(false), 2000);
    } catch {
      // Clipboard blocked
    }
  };

  const countdownNode = useMemo(() => {
    if (!event) return null;
    if (event.status === 'live') {
      return (
        <div className="inline-flex items-center gap-2 border border-emerald-400/50 bg-emerald-500/15 px-3 py-1.5 font-mono text-xs uppercase tracking-[0.14em] text-emerald-300">
          <Radio className="h-3.5 w-3.5 animate-pulse" />
          Live Event in Progress
        </div>
      );
    }
    if (event.status !== 'upcoming' || !event.startsAtIso) return null;
    const startMs = Date.parse(event.startsAtIso);
    if (!Number.isFinite(startMs)) return null;
    const delta = startMs - nowMs;
    if (delta <= 0) {
      return (
        <div className="inline-flex items-center gap-2 border border-amber-400/50 bg-amber-500/10 px-3 py-1.5 font-mono text-xs uppercase tracking-[0.14em] text-amber-300">
          <Clock className="h-3.5 w-3.5" />
          Start Window Reached — Awaiting Authoritative Status
        </div>
      );
    }
    return (
      <div className="inline-flex items-center gap-2 border border-[#8429E8]/50 bg-[#8429E8]/15 px-3 py-1.5 font-mono text-xs uppercase tracking-[0.14em] text-[#D8B4FE] tabular-nums">
        <Clock className="h-3.5 w-3.5 text-[#A855F7]" />
        Starts in {formatCountdown(delta)}
      </div>
    );
  }, [event, nowMs]);

  const discordHref =
    sanitizeSafeExternalUrl(event?.discordAnnouncementUrl) ||
    OFFICIAL_RIVALZ_CONFIG.discord.initialChannelUrl;
  const rulesHref = sanitizeSafeExternalUrl(event?.rulesUrl);

  return (
    <div className="min-h-[100dvh] w-full bg-[#07060A] px-4 pt-[calc(88px+var(--safe-top))] pb-[max(4rem,var(--safe-bottom))] text-[#F5F3F8] sm:px-8 lg:px-12">
      <div className="mx-auto max-w-[1180px] space-y-8">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <button
            type="button"
            onClick={() => navigateWithTransition('/events')}
            className="inline-flex min-h-[44px] items-center gap-2 font-mono text-xs uppercase tracking-[0.16em] text-[#8E8B98] transition-colors hover:text-white"
          >
            <ArrowLeft className="h-4 w-4" />
            All Competitive Events
          </button>

          <div className="flex flex-wrap items-center gap-2.5">
            <button
              type="button"
              onClick={() => void shareEventLink()}
              className="inline-flex min-h-[44px] items-center gap-2 border border-white/15 bg-[#0A090F] px-3.5 py-2 font-mono text-[11px] uppercase tracking-[0.15em] text-[#D4D0DE] transition-colors hover:border-[#8429E8] hover:text-white"
            >
              {copiedShare ? (
                <>
                  <Check className="h-3.5 w-3.5 text-emerald-400" />
                  Copied Link
                </>
              ) : (
                <>
                  <Copy className="h-3.5 w-3.5 text-[#A855F7]" />
                  Share Event
                </>
              )}
            </button>
            <button
              type="button"
              onClick={() => void loadDetail(true)}
              className="inline-flex min-h-[44px] items-center gap-2 border border-white/15 bg-[#0A090F] px-3.5 py-2 font-mono text-[11px] uppercase tracking-[0.15em] text-[#D4D0DE] transition-colors hover:border-white/35 hover:text-white"
            >
              <RefreshCw
                className={`h-3.5 w-3.5 ${status === 'loading' ? 'animate-spin' : ''}`}
              />
              Refresh
            </button>
          </div>
        </div>

        <BackendStateNotice
          status={status}
          meta={meta}
          errorMessage={errorMsg}
          title={
            status === 'not_found'
              ? 'Competitive Event Not Found or Endpoint Awaiting Antigravity Deployment'
              : undefined
          }
          onRetry={() => void loadDetail(true)}
          onFixturesToggled={() => void loadDetail(true)}
        />

        {event && (
          <>
            <header className="space-y-4 border-b border-white/[0.08] pb-6">
              <div className="flex flex-wrap items-center gap-2.5">
                <span
                  className={`border px-2.5 py-1 font-mono text-[10px] uppercase tracking-[0.16em] ${STATUS_STYLE[event.status].border} ${STATUS_STYLE[event.status].bg} ${STATUS_STYLE[event.status].text}`}
                >
                  {STATUS_STYLE[event.status].label}
                </span>
                <span className="font-mono text-[11px] uppercase tracking-[0.16em] text-[#A855F7]">
                  {event.category}
                </span>
                {event.formatLabel && (
                  <>
                    <span className="text-[#45414F]">·</span>
                    <span className="font-mono text-[11px] uppercase tracking-[0.16em] text-[#A4A0AC]">
                      {event.formatLabel}
                    </span>
                  </>
                )}
              </div>

              <h1 className="font-minecraft text-3xl font-bold tracking-[-0.01em] text-white sm:text-5xl">
                {event.title}
              </h1>

              {(event.description || event.summary) && (
                <p className="max-w-3xl text-sm leading-relaxed text-[#C8C4D4]">
                  {event.description || event.summary}
                </p>
              )}

              <div className="flex flex-wrap items-center gap-3 pt-1">
                {countdownNode}
                <a
                  href={discordHref}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex min-h-[44px] items-center gap-2 border border-[#8429E8]/60 bg-[#8429E8]/20 px-4 py-2 font-mono text-[11px] uppercase tracking-[0.16em] text-white transition-colors hover:bg-[#8429E8]/35"
                >
                  <span>Discord Announcement</span>
                  <ExternalLink className="h-3.5 w-3.5" />
                </a>
                {rulesHref ? (
                  <a
                    href={rulesHref}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex min-h-[44px] items-center gap-2 border border-white/15 px-4 py-2 font-mono text-[11px] uppercase tracking-[0.16em] text-[#D4D0DE] transition-colors hover:border-white/35 hover:text-white"
                  >
                    <span>External Rules</span>
                    <ExternalLink className="h-3.5 w-3.5" />
                  </a>
                ) : (
                  <button
                    type="button"
                    onClick={() => navigateWithTransition('/kit-rules')}
                    className="inline-flex min-h-[44px] items-center gap-2 border border-white/15 px-4 py-2 font-mono text-[11px] uppercase tracking-[0.16em] text-[#D4D0DE] transition-colors hover:border-white/35 hover:text-white"
                  >
                    <span>Competitive Kit Rules</span>
                    <ArrowUpRight className="h-3.5 w-3.5 text-[#A855F7]" />
                  </button>
                )}
              </div>
            </header>

            {/* Key Event Metadata */}
            <section className="grid grid-cols-1 gap-px border border-white/10 bg-white/[0.08] sm:grid-cols-2 lg:grid-cols-4">
              <div className="bg-[#060509] p-5">
                <div className="flex items-center gap-2 font-mono text-[10px] uppercase tracking-[0.18em] text-[#726E7C]">
                  <Calendar className="h-3.5 w-3.5 text-[#A855F7]" />
                  <span>Start Window</span>
                </div>
                <div className="mt-2 font-mono text-xs leading-relaxed text-white">
                  {formatLocalizedDate(event.startsAtIso, event.timezoneLabel)}
                </div>
              </div>

              <div className="bg-[#060509] p-5">
                <div className="flex items-center gap-2 font-mono text-[10px] uppercase tracking-[0.18em] text-[#726E7C]">
                  <MapPin className="h-3.5 w-3.5 text-[#A855F7]" />
                  <span>Arena / Location</span>
                </div>
                <div className="mt-2 font-mono text-xs text-white">
                  {event.locationOrArena || 'Rivalz SMP Main World'}
                </div>
              </div>

              <div className="bg-[#060509] p-5">
                <div className="flex items-center gap-2 font-mono text-[10px] uppercase tracking-[0.18em] text-[#726E7C]">
                  <Users className="h-3.5 w-3.5 text-[#A855F7]" />
                  <span>Participants</span>
                </div>
                <div className="mt-2 font-mono text-sm font-bold text-white tabular-nums">
                  {event.participantCount !== null
                    ? `${event.participantCount}${
                        event.maxParticipants !== null
                          ? ` / ${event.maxParticipants}`
                          : ''
                      }`
                    : `${event.participants.length} Listed`}
                </div>
              </div>

              <div className="bg-[#060509] p-5">
                <div className="flex items-center gap-2 font-mono text-[10px] uppercase tracking-[0.18em] text-[#726E7C]">
                  <Trophy className="h-3.5 w-3.5 text-[#F2BC45]" />
                  <span>Prize / Stakes</span>
                </div>
                <div className="mt-2 font-mono text-xs font-semibold text-[#F2BC45]">
                  {event.prizeSummary || 'Official Competitive Standing'}
                </div>
              </div>
            </section>

            {/* Results Banner if Present */}
            {event.resultsSummary && (
              <section className="border border-[#F2BC45]/45 bg-[#F2BC45]/[0.06] p-5 space-y-1.5">
                <div className="flex items-center gap-2 font-mono text-[10px] uppercase tracking-[0.2em] text-[#F2BC45]">
                  <Trophy className="h-3.5 w-3.5" />
                  <span>Official Event Results</span>
                </div>
                <p className="text-sm leading-relaxed text-white">
                  {event.resultsSummary}
                </p>
              </section>
            )}

            <div className="grid grid-cols-1 gap-8 lg:grid-cols-12">
              {/* Phases & Rules */}
              <div className="space-y-6 lg:col-span-7">
                {event.bracketsOrPhases.length > 0 && (
                  <section className="border border-white/10 bg-[#050408] p-5 space-y-4">
                    <h2 className="font-mono text-xs uppercase tracking-[0.2em] text-[#A855F7]">
                      Schedule &amp; Bracket Phases
                    </h2>
                    <ul className="divide-y divide-white/[0.08]">
                      {event.bracketsOrPhases.map((phase, i) => (
                        <li key={`${phase.label}-${i}`} className="py-3 first:pt-0 last:pb-0">
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <span className="font-display text-sm font-semibold text-white">
                              {phase.label}
                            </span>
                            {phase.timeIso && (
                              <span className="font-mono text-[11px] text-[#A855F7]">
                                {formatLocalizedDate(
                                  phase.timeIso,
                                  event.timezoneLabel,
                                )}
                              </span>
                            )}
                          </div>
                          {phase.note && (
                            <p className="mt-1 text-xs leading-relaxed text-[#9A96A4]">
                              {phase.note}
                            </p>
                          )}
                        </li>
                      ))}
                    </ul>
                  </section>
                )}

                {event.rules.length > 0 && (
                  <section className="border border-white/10 bg-[#050408] p-5 space-y-4">
                    <div className="flex items-center gap-2 font-mono text-xs uppercase tracking-[0.2em] text-[#A855F7]">
                      <ShieldCheck className="h-4 w-4" />
                      <span>Event Rules &amp; Compliance</span>
                    </div>
                    <ol className="space-y-2.5 text-sm leading-relaxed text-[#C8C4D4]">
                      {event.rules.map((rule, i) => (
                        <li key={i} className="flex items-start gap-3">
                          <span className="font-mono text-xs text-[#8E8B98] tabular-nums">
                            {String(i + 1).padStart(2, '0')}
                          </span>
                          <span>{rule}</span>
                        </li>
                      ))}
                    </ol>
                  </section>
                )}
              </div>

              {/* Participant Roster */}
              <div className="lg:col-span-5">
                <section className="border border-white/10 bg-[#050408] p-5 space-y-4">
                  <div className="flex items-center justify-between">
                    <h2 className="font-mono text-xs uppercase tracking-[0.2em] text-[#A855F7]">
                      Registered Roster ({event.participants.length})
                    </h2>
                  </div>

                  {event.participants.length === 0 ? (
                    <p className="py-6 text-xs text-[#726E7C]">
                      Participant roster entries have not been published for
                      this event yet.
                    </p>
                  ) : (
                    <ul className="divide-y divide-white/[0.08]">
                      {event.participants.map((p) => {
                        const targetPath =
                          p.kind === 'team'
                            ? `/teams/${encodeURIComponent(p.id)}`
                            : `/players/${encodeURIComponent(p.id)}`;
                        return (
                          <li
                            key={`${p.kind}-${p.id}`}
                            className="flex items-center justify-between gap-3 py-3 first:pt-0 last:pb-0"
                          >
                            <div className="min-w-0">
                              <div className="flex items-center gap-2">
                                {p.seed !== null && (
                                  <span className="font-mono text-[11px] text-[#F2BC45] tabular-nums">
                                    #{p.seed}
                                  </span>
                                )}
                                <span className="truncate text-sm font-medium text-white">
                                  {p.name}
                                </span>
                                <span className="font-mono text-[10px] uppercase tracking-wider text-[#726E7C]">
                                  {p.kind}
                                </span>
                              </div>
                              {p.result && (
                                <p className="mt-0.5 font-mono text-[11px] text-[#A4A0AC]">
                                  {p.result}
                                </p>
                              )}
                            </div>

                            {p.id && (
                              <button
                                type="button"
                                onClick={() => navigateWithTransition(targetPath)}
                                className="inline-flex min-h-[40px] shrink-0 items-center gap-1 border border-white/12 px-2.5 py-1 font-mono text-[10px] uppercase tracking-wider text-[#D4D0DE] transition-colors hover:border-[#8429E8] hover:text-white"
                              >
                                Profile
                                <ArrowUpRight className="h-3 w-3 text-[#A855F7]" />
                              </button>
                            )}
                          </li>
                        );
                      })}
                    </ul>
                  )}
                </section>
              </div>
            </div>
          </>
        )}
      </div>
    </div>
  );
};
