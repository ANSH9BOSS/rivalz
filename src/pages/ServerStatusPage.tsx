import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Activity,
  ArrowUpRight,
  Check,
  Copy,
  Cpu,
  ExternalLink,
  MessageSquare,
  Radio,
  RefreshCw,
  Server,
  ShieldAlert,
  Users,
} from 'lucide-react';
import type {
  ApiMeta,
  IntegrationCapabilitiesSnapshot,
  LiveServerTelemetry,
  RegisteredPlayerSummary,
  ServerHistoryPoint,
} from '../types/rivalzCore';
import { OFFICIAL_RIVALZ_CONFIG } from '../config/officialConfig';
import { rivalzApiClient } from '../services/rivalzApiClient';
import {
  rivalzWsClient,
  type WsConnectionState,
} from '../services/rivalzWsClient';
import { useCopyServerIp } from '../hooks/useCopyServerIp';
import { useRouteTransition } from '../engine/transitions/TransitionContext';
import { RivalzLogo } from '../components/brand/RivalzLogo';
import { MinecraftHeadAvatar } from '../components/minecraft/MinecraftHeadAvatar';
import { BackendStateNotice } from '../components/common/BackendStateNotice';
import { Tooltip } from '../components/common/Tooltip';
import {
  formatIsoDateTime,
  formatNullableNumber,
  formatUptimeMs,
} from '../utils/security';

export const ServerStatusPage: React.FC = () => {
  const { navigateWithTransition } = useRouteTransition();
  const { serverAddress, copied, copyIp } = useCopyServerIp();

  const [telemetry, setTelemetry] = useState<LiveServerTelemetry | null>(null);
  const [capabilities, setCapabilities] =
    useState<IntegrationCapabilitiesSnapshot | null>(null);
  const [historyPoints, setHistoryPoints] = useState<ServerHistoryPoint[]>([]);
  const [historySource, setHistorySource] = useState<
    'rest_24h' | 'ws_session_only'
  >('ws_session_only');
  const [sessionPoints, setSessionPoints] = useState<ServerHistoryPoint[]>([]);
  const [onlinePlayers, setOnlinePlayers] = useState<RegisteredPlayerSummary[]>(
    [],
  );
  const [loadingOnlinePlayers, setLoadingOnlinePlayers] = useState(false);

  const [meta, setMeta] = useState<ApiMeta | null>(null);
  const [status, setStatus] = useState<
    'loading' | 'ready' | 'stale' | 'unavailable'
  >('loading');
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [wsState, setWsState] = useState<WsConnectionState>('disconnected');
  const [wsRevision, setWsRevision] = useState(0);

  const fetchOnlinePlayers = useCallback(
    async (playersOnlineCount: number | null, signal?: AbortSignal) => {
      if (!playersOnlineCount || playersOnlineCount <= 0) {
        setOnlinePlayers([]);
        return;
      }
      setLoadingOnlinePlayers(true);
      const res = await rivalzApiClient.getPlayersList('', 100, 0, signal, true);
      if (signal?.aborted) return;
      setLoadingOnlinePlayers(false);
      if (res.ok && res.data) {
        setOnlinePlayers(res.data.items.filter((p) => p.online));
      }
    },
    [],
  );

  const appendSessionPoint = useCallback((t: LiveServerTelemetry) => {
    const point: ServerHistoryPoint = {
      timestampIso: t.lastHeartbeatAt || t.lastSyncIso || new Date().toISOString(),
      online: t.online,
      playersOnline: t.playersOnline ?? 0,
      playersMax: t.playersMax,
      tps: t.tps1m ?? t.tps,
      mspt: t.mspt,
    };
    setSessionPoints((prev) => {
      const last = prev[prev.length - 1];
      if (last && last.timestampIso === point.timestampIso) return prev;
      return [...prev, point].slice(-40);
    });
  }, []);

  const loadStatus = useCallback(
    async (bypassCache = false, signal?: AbortSignal) => {
      const [statusRes, capRes, histRes] = await Promise.all([
        rivalzApiClient.getServerStatus(signal, bypassCache),
        rivalzApiClient.getIntegrationCapabilities(signal, bypassCache),
        rivalzApiClient.getServerHistory(24, signal, bypassCache),
      ]);
      if (signal?.aborted) return;

      setMeta(statusRes.meta);
      if (capRes.ok && capRes.data) {
        setCapabilities(capRes.data);
      }
      if (histRes.ok && histRes.data && histRes.data.length > 0) {
        setHistoryPoints(histRes.data);
        setHistorySource('rest_24h');
      } else {
        setHistoryPoints([]);
        setHistorySource('ws_session_only');
      }

      if (statusRes.ok && statusRes.data) {
        setTelemetry(statusRes.data);
        appendSessionPoint(statusRes.data);
        setStatus(statusRes.status === 'stale' ? 'stale' : 'ready');
        setErrorMsg(statusRes.errorMessage);
        void fetchOnlinePlayers(statusRes.data.playersOnline, signal);
      } else {
        setTelemetry(null);
        setOnlinePlayers([]);
        setStatus('unavailable');
        setErrorMsg(statusRes.errorMessage);
      }
    },
    [appendSessionPoint, fetchOnlinePlayers],
  );

  useEffect(() => {
    const ctrl = new AbortController();
    void loadStatus(false, ctrl.signal);

    const unsubState = rivalzWsClient.subscribeState((s, rev) => {
      setWsState(s);
      setWsRevision(rev);
    });
    const unsubEvents = rivalzWsClient.subscribeEvents((ev) => {
      if (ev.type === 'server_status') {
        setTelemetry(ev.payload);
        appendSessionPoint(ev.payload);
        setStatus('ready');
        void fetchOnlinePlayers(ev.payload.playersOnline);
      } else if (ev.type === 'player_presence') {
        void fetchOnlinePlayers(1);
      } else if (ev.type === 'revision_gap') {
        void loadStatus(true);
      }
    });

    const timer = window.setInterval(() => {
      if (document.visibilityState === 'visible') {
        void loadStatus(true);
      }
    }, 30_000);

    return () => {
      window.clearInterval(timer);
      ctrl.abort();
      unsubState();
      unsubEvents();
    };
  }, [loadStatus, appendSessionPoint, fetchOnlinePlayers]);

  const activeChartPoints = useMemo(() => {
    return historySource === 'rest_24h' ? historyPoints : sessionPoints;
  }, [historySource, historyPoints, sessionPoints]);

  const chartGeometry = useMemo(() => {
    if (activeChartPoints.length < 2) return null;
    const width = 640;
    const height = 132;
    const padX = 12;
    const padY = 14;
    const usableW = width - padX * 2;
    const usableH = height - padY * 2;

    const maxPlayers = Math.max(
      1,
      ...activeChartPoints.map((p) => p.playersOnline),
    );
    const tpsValues = activeChartPoints
      .map((p) => p.tps)
      .filter((v): v is number => v !== null && Number.isFinite(v));
    const minTps = tpsValues.length > 0 ? Math.min(15, ...tpsValues) : 0;
    const maxTps = Math.max(20, ...tpsValues);

    const playerPolyline = activeChartPoints
      .map((p, idx) => {
        const x = padX + (idx / (activeChartPoints.length - 1)) * usableW;
        const y = padY + usableH - (p.playersOnline / maxPlayers) * usableH;
        return `${x.toFixed(1)},${y.toFixed(1)}`;
      })
      .join(' ');

    const tpsPolyline = activeChartPoints
      .map((p, idx) => {
        if (p.tps === null) return null;
        const x = padX + (idx / (activeChartPoints.length - 1)) * usableW;
        const norm = (p.tps - minTps) / Math.max(1, maxTps - minTps);
        const y = padY + usableH - Math.max(0, Math.min(1, norm)) * usableH;
        return `${x.toFixed(1)},${y.toFixed(1)}`;
      })
      .filter((pt): pt is string => pt !== null)
      .join(' ');

    return { width, height, playerPolyline, tpsPolyline, maxPlayers };
  }, [activeChartPoints]);

  return (
    <div className="min-h-screen bg-[#07060A] px-5 pt-28 pb-20 text-zinc-100 sm:px-8">
      <div className="mx-auto max-w-5xl space-y-8">
        <header className="flex flex-col justify-between gap-4 border-b border-white/[0.07] pb-6 lg:flex-row lg:items-end">
          <div className="space-y-3">
            <RivalzLogo size="sm" />
            <div>
              <p className="font-mono text-xs uppercase tracking-[0.2em] text-purple-400">
                Rivalz Core · Infrastructure Telemetry
              </p>
              <h1 className="mt-1.5 font-minecraft text-3xl font-bold tracking-[-0.01em] text-white sm:text-4xl">
                Server Status
              </h1>
              <p className="mt-1 text-sm text-zinc-400">
                Real-time node availability, player capacity, TPS / MSPT
                diagnostics, integration capabilities, and WebSocket stream
                state.
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <Tooltip content="Copy Minecraft Java server address">
              <button
                type="button"
                onClick={() => void copyIp()}
                className="flex min-h-[44px] items-center gap-2 border border-purple-500/40 bg-purple-950/30 px-4 py-2 font-mono text-xs uppercase tracking-[0.15em] text-white transition hover:bg-purple-800/40"
              >
                {copied ? (
                  <>
                    <Check className="h-3.5 w-3.5 text-emerald-400" />
                    Copied {serverAddress}
                  </>
                ) : (
                  <>
                    <Copy className="h-3.5 w-3.5 text-purple-300" />
                    {telemetry?.address || serverAddress}
                  </>
                )}
              </button>
            </Tooltip>
            <button
              type="button"
              onClick={() => navigateWithTransition('/community')}
              className="flex min-h-[44px] items-center gap-2 border border-white/15 bg-[#0A090F] px-3.5 py-2 font-mono text-xs uppercase tracking-[0.14em] text-zinc-200 transition hover:border-[#8429E8] hover:text-white"
            >
              <MessageSquare className="h-3.5 w-3.5 text-purple-300" />
              Community
            </button>
            <a
              href={OFFICIAL_RIVALZ_CONFIG.discord.initialChannelUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="flex min-h-[44px] items-center gap-1.5 border border-white/15 bg-[#0A090F] px-3.5 py-2 font-mono text-xs uppercase tracking-[0.14em] text-zinc-200 transition hover:border-white/30 hover:text-white"
            >
              <span>Discord</span>
              <ExternalLink className="h-3.5 w-3.5" />
            </a>
            <Tooltip content="Force live REST telemetry & capability sync">
              <button
                type="button"
                onClick={() => void loadStatus(true)}
                className="flex min-h-[44px] items-center gap-2 border border-white/15 bg-[#0A090F] px-3.5 py-2 font-mono text-xs uppercase tracking-[0.15em] text-zinc-200 transition hover:border-white/30"
              >
                <RefreshCw
                  className={`h-3.5 w-3.5 ${status === 'loading' ? 'animate-spin' : ''}`}
                />
                Refresh
              </button>
            </Tooltip>
          </div>
        </header>

        <BackendStateNotice
          status={status}
          meta={meta}
          errorMessage={errorMsg}
          onRetry={() => void loadStatus(true)}
          onFixturesToggled={() => void loadStatus(true)}
        />

        {telemetry && (
          <section aria-label="Server Telemetry Metrics" className="space-y-6">
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4 tabular-nums">
              <div className="border border-white/10 bg-[#0A090F] p-5">
                <div className="flex items-center justify-between font-mono text-[11px] uppercase tracking-[0.16em] text-zinc-400">
                  <span>Server State</span>
                  <Server className="h-4 w-4 text-purple-400" />
                </div>
                <div className="mt-3 flex items-center gap-2.5">
                  <span
                    className={`h-2.5 w-2.5 ${
                      telemetry.online ? 'bg-emerald-400' : 'bg-rose-500'
                    }`}
                  />
                  <span className="font-tight text-2xl font-bold text-white">
                    {telemetry.serverStatus ||
                      (telemetry.online ? 'ONLINE' : 'OFFLINE')}
                  </span>
                </div>
                <p className="mt-2 font-mono text-xs text-zinc-500">
                  {telemetry.freshness}
                  {telemetry.ageSeconds !== null
                    ? ` · ${telemetry.ageSeconds}s ago`
                    : ''}
                </p>
              </div>

              <div className="border border-white/10 bg-[#0A090F] p-5">
                <div className="font-mono text-[11px] uppercase tracking-[0.16em] text-zinc-400">
                  Active Players
                </div>
                <div className="mt-3 font-mono text-2xl font-bold text-white">
                  {formatNullableNumber(telemetry.playersOnline)}
                  <span className="text-base font-normal text-zinc-500">
                    {' '}
                    / {formatNullableNumber(telemetry.playersMax)}
                  </span>
                </div>
                <p className="mt-2 font-mono text-xs text-zinc-500">
                  Node: {telemetry.serverId}
                </p>
              </div>

              <div className="border border-white/10 bg-[#0A090F] p-5">
                <div className="font-mono text-[11px] uppercase tracking-[0.16em] text-zinc-400">
                  Tick Performance
                </div>
                <div className="mt-3 font-mono text-2xl font-bold text-white">
                  {telemetry.tps1m !== null
                    ? `${telemetry.tps1m.toFixed(1)} TPS`
                    : '—'}
                </div>
                <p className="mt-2 font-mono text-xs text-zinc-500">
                  MSPT:{' '}
                  {telemetry.mspt !== null
                    ? `${telemetry.mspt.toFixed(2)} ms`
                    : 'Unavailable'}
                </p>
              </div>

              <div className="border border-white/10 bg-[#0A090F] p-5">
                <div className="flex items-center justify-between font-mono text-[11px] uppercase tracking-[0.16em] text-zinc-400">
                  <span>Live Stream</span>
                  <Radio className="h-4 w-4 text-purple-400" />
                </div>
                <div className="mt-3 font-mono text-lg font-bold uppercase text-white">
                  {wsState.replace('_', ' ')}
                </div>
                <p className="mt-2 font-mono text-xs text-zinc-500">
                  Revision #{wsRevision || meta?.revision || 0}
                </p>
              </div>
            </div>

            <div className="border border-white/10 bg-[#0A090F] p-6">
              <dl className="grid grid-cols-1 gap-5 text-sm sm:grid-cols-2 lg:grid-cols-4 tabular-nums">
                <div>
                  <dt className="font-mono text-[11px] uppercase tracking-[0.16em] text-zinc-500">
                    Minecraft Version
                  </dt>
                  <dd className="mt-1 font-mono text-zinc-200">
                    {telemetry.version || '—'}
                  </dd>
                </div>
                <div>
                  <dt className="font-mono text-[11px] uppercase tracking-[0.16em] text-zinc-500">
                    Uptime
                  </dt>
                  <dd className="mt-1 font-mono text-zinc-200">
                    {formatUptimeMs(telemetry.uptimeMs)}
                  </dd>
                </div>
                <div>
                  <dt className="font-mono text-[11px] uppercase tracking-[0.16em] text-zinc-500">
                    TPS (1m / 5m / 15m)
                  </dt>
                  <dd className="mt-1 font-mono text-zinc-200">
                    {telemetry.tps1m !== null ? telemetry.tps1m.toFixed(1) : '—'}{' '}
                    /{' '}
                    {telemetry.tps5m !== null ? telemetry.tps5m.toFixed(1) : '—'}{' '}
                    /{' '}
                    {telemetry.tps15m !== null
                      ? telemetry.tps15m.toFixed(1)
                      : '—'}
                  </dd>
                </div>
                <div>
                  <dt className="font-mono text-[11px] uppercase tracking-[0.16em] text-zinc-500">
                    Last Bridge Heartbeat
                  </dt>
                  <dd className="mt-1 font-mono text-zinc-200">
                    {formatIsoDateTime(
                      telemetry.lastHeartbeatAt ||
                        telemetry.lastSyncIso ||
                        meta?.syncedAtIso,
                    )}
                  </dd>
                </div>
              </dl>
              <div className="mt-4 border-t border-white/5 pt-4 font-mono text-[11px] text-zinc-500">
                Last successful synchronization:{' '}
                <span className="text-zinc-300">
                  {formatIsoDateTime(telemetry.lastSyncIso)}
                </span>
              </div>
            </div>
          </section>
        )}

        {/* Live Online Players Directory (Zero Coordinates) */}
        {telemetry && (
          <section
            aria-label="Currently Online Players"
            className="border border-white/10 bg-[#0A090F] p-6 space-y-4"
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2 font-mono text-xs uppercase tracking-[0.2em] text-purple-300">
                <Users className="h-4 w-4" />
                <span>Connected Players Now</span>
              </div>
              <span className="font-mono text-xs text-zinc-400 tabular-nums">
                {formatNullableNumber(telemetry.playersOnline)} Connected
              </span>
            </div>

            {!telemetry.playersOnline || telemetry.playersOnline <= 0 ? (
              <p className="font-mono text-xs text-zinc-500">
                0 Players Currently Connected to {serverAddress}.
              </p>
            ) : loadingOnlinePlayers && onlinePlayers.length === 0 ? (
              <p className="font-mono text-xs text-zinc-400">
                Synchronizing connected player roster...
              </p>
            ) : onlinePlayers.length === 0 ? (
              <p className="font-mono text-xs text-zinc-500">
                Server reports {telemetry.playersOnline} online players; public
                roster flags have not resolved yet.
              </p>
            ) : (
              <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
                {onlinePlayers.map((player) => (
                  <button
                    key={player.uuid}
                    type="button"
                    onClick={() =>
                      navigateWithTransition(
                        `/players/${encodeURIComponent(player.uuid)}`,
                      )
                    }
                    className="flex min-h-[52px] items-center justify-between gap-3 border border-white/10 bg-[#060509] px-3.5 py-2.5 text-left transition-colors hover:border-[#8429E8] hover:bg-[#0D0B14]"
                  >
                    <div className="flex min-w-0 items-center gap-3">
                      <MinecraftHeadAvatar
                        skin={player.skin}
                        sizePx={30}
                        alt={player.username}
                      />
                      <div className="min-w-0">
                        <div className="flex items-center gap-2">
                          <span className="h-2 w-2 shrink-0 bg-emerald-400" />
                          <span className="truncate font-tight text-sm font-semibold text-white">
                            {player.username}
                          </span>
                        </div>
                        <div className="font-mono text-[10px] text-zinc-400 tabular-nums">
                          {player.currentRank && player.currentRank > 0
                            ? `Ranked #${player.currentRank}`
                            : 'Unranked'}
                          {player.rating !== null
                            ? ` · ${formatNullableNumber(player.rating)} ELO`
                            : ''}
                        </div>
                      </div>
                    </div>
                    <ArrowUpRight className="h-3.5 w-3.5 shrink-0 text-[#A855F7]" />
                  </button>
                ))}
              </div>
            )}
          </section>
        )}

        {/* Historical Telemetry / Live Session Stream Chart */}
        <section
          aria-label="Telemetry Timeline"
          className="border border-white/10 bg-[#0A090F] p-6 space-y-4"
        >
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2 font-mono text-xs uppercase tracking-[0.2em] text-purple-300">
              <Activity className="h-4 w-4" />
              <span>
                {historySource === 'rest_24h'
                  ? '24-Hour Historical Telemetry'
                  : 'Live Session Telemetry Buffer'}
              </span>
            </div>
            <span className="font-mono text-[10px] uppercase tracking-[0.16em] text-zinc-400">
              {historySource === 'rest_24h'
                ? 'Source: /api/v1/server/history'
                : 'Live WebSocket / Poll Samples'}
            </span>
          </div>

          {historySource === 'ws_session_only' && (
            <div className="flex items-start gap-2.5 border border-white/[0.08] bg-[#060509] px-3.5 py-2.5 text-xs text-zinc-400">
              <ShieldAlert className="mt-0.5 h-3.5 w-3.5 shrink-0 text-amber-400" />
              <span>
                Historical 24h REST timeline (/api/v1/server/history) is
                awaiting deployment on Antigravity. Displaying verified
                telemetry samples captured since you opened this page (
                {sessionPoints.length} recorded).
              </span>
            </div>
          )}

          {chartGeometry ? (
            <div className="space-y-2">
              <div className="flex flex-wrap items-center gap-4 font-mono text-[11px] text-zinc-400 tabular-nums">
                <span className="inline-flex items-center gap-1.5">
                  <span className="h-2 w-2 bg-[#A855F7]" />
                  Players Online (Peak {chartGeometry.maxPlayers})
                </span>
                {chartGeometry.tpsPolyline && (
                  <span className="inline-flex items-center gap-1.5">
                    <span className="h-2 w-2 bg-emerald-400" />
                    Tick Rate (TPS)
                  </span>
                )}
              </div>
              <svg
                viewBox={`0 0 ${chartGeometry.width} ${chartGeometry.height}`}
                className="h-36 w-full border border-white/[0.06] bg-[#050408]"
                role="img"
                aria-label="Server player and TPS telemetry chart"
              >
                <polyline
                  fill="none"
                  stroke="#A855F7"
                  strokeWidth="2"
                  points={chartGeometry.playerPolyline}
                />
                {chartGeometry.tpsPolyline && (
                  <polyline
                    fill="none"
                    stroke="#34D399"
                    strokeWidth="1.5"
                    strokeDasharray="4 3"
                    points={chartGeometry.tpsPolyline}
                  />
                )}
              </svg>
            </div>
          ) : (
            <div className="border border-white/[0.06] bg-[#050408] p-5 font-mono text-xs text-zinc-500">
              Capturing initial live telemetry samples... Graph appears
              automatically as additional heartbeats arrive.
            </div>
          )}
        </section>

        {capabilities && (
          <section
            aria-label="Integration Capabilities"
            className="border border-white/10 bg-[#0A090F] p-6 space-y-4"
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2 font-mono text-xs uppercase tracking-[0.2em] text-purple-300">
                <Cpu className="h-4 w-4" />
                <span>Bridge Plugin Capabilities</span>
              </div>
              <span className="font-mono text-xs text-zinc-400">
                Competitive ELO Engine:{' '}
                <strong
                  className={
                    capabilities.competitiveEngineEnabled
                      ? 'text-emerald-400'
                      : 'text-amber-300'
                  }
                >
                  {capabilities.competitiveEngineEnabled ? 'ACTIVE' : 'INACTIVE'}
                </strong>
              </span>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs tabular-nums">
                <thead className="border-b border-white/10 font-mono uppercase tracking-wider text-zinc-500">
                  <tr>
                    <th className="py-2.5 pr-4">Integration</th>
                    <th className="py-2.5 pr-4">Plugin</th>
                    <th className="py-2.5 pr-4">Version / API</th>
                    <th className="py-2.5 text-right">State</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-white/5 font-mono">
                  {capabilities.integrations.map((item) => (
                    <tr key={item.integrationId}>
                      <td className="py-2.5 pr-4 text-white">
                        {item.integrationId}
                      </td>
                      <td className="py-2.5 pr-4 text-zinc-300">
                        {item.pluginName}
                      </td>
                      <td className="py-2.5 pr-4 text-zinc-400">
                        {item.pluginVersion || '—'} ·{' '}
                        {item.apiVersion || 'none'}
                      </td>
                      <td className="py-2.5 text-right">
                        <span
                          className={
                            item.state === 'AVAILABLE'
                              ? 'text-emerald-400'
                              : 'text-zinc-500'
                          }
                        >
                          {item.state}
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
        )}
      </div>
    </div>
  );
};
