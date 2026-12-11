import React, { useCallback, useEffect, useState } from 'react';
import { Copy, Check, RefreshCw, Radio, Server, Cpu } from 'lucide-react';
import type {
  ApiMeta,
  IntegrationCapabilitiesSnapshot,
  LiveServerTelemetry,
} from '../types/rivalzCore';
import { rivalzApiClient } from '../services/rivalzApiClient';
import {
  rivalzWsClient,
  type WsConnectionState,
} from '../services/rivalzWsClient';
import { BackendStateNotice } from '../components/common/BackendStateNotice';
import {
  formatIsoDateTime,
  formatNullableNumber,
  formatUptimeMs,
} from '../utils/security';

export const ServerStatusPage: React.FC = () => {
  const [telemetry, setTelemetry] = useState<LiveServerTelemetry | null>(null);
  const [capabilities, setCapabilities] =
    useState<IntegrationCapabilitiesSnapshot | null>(null);
  const [meta, setMeta] = useState<ApiMeta | null>(null);
  const [status, setStatus] = useState<
    'loading' | 'ready' | 'stale' | 'unavailable'
  >('loading');
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [wsState, setWsState] = useState<WsConnectionState>('disconnected');
  const [wsRevision, setWsRevision] = useState(0);
  const [copiedIp, setCopiedIp] = useState(false);

  const loadStatus = useCallback(
    async (bypassCache = false, signal?: AbortSignal) => {
      const [statusRes, capRes] = await Promise.all([
        rivalzApiClient.getServerStatus(signal, bypassCache),
        rivalzApiClient.getIntegrationCapabilities(signal, bypassCache),
      ]);
      if (signal?.aborted) return;

      setMeta(statusRes.meta);
      if (capRes.ok && capRes.data) {
        setCapabilities(capRes.data);
      }
      if (statusRes.ok && statusRes.data) {
        setTelemetry(statusRes.data);
        setStatus(statusRes.status === 'stale' ? 'stale' : 'ready');
        setErrorMsg(statusRes.errorMessage);
      } else {
        setTelemetry(null);
        setStatus('unavailable');
        setErrorMsg(statusRes.errorMessage);
      }
    },
    [],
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
        setStatus('ready');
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
  }, [loadStatus]);

  const copyServerAddress = async () => {
    const ip = telemetry?.address || 'play.rivalzsmp.fun';
    try {
      await navigator.clipboard.writeText(ip);
      setCopiedIp(true);
      window.setTimeout(() => setCopiedIp(false), 2000);
    } catch {
      // Clipboard blocked in restricted contexts
    }
  };

  return (
    <div className="min-h-screen bg-[#000000] px-5 pt-28 pb-20 text-zinc-100 sm:px-8">
      <div className="mx-auto max-w-5xl space-y-8">
        <header className="flex flex-col justify-between gap-4 border-b border-white/10 pb-6 sm:flex-row sm:items-end">
          <div>
            <p className="font-mono text-xs uppercase tracking-[0.24em] text-purple-400">
              Rivalz Core · Infrastructure Telemetry
            </p>
            <h1 className="mt-2 font-tight text-3xl font-extrabold tracking-tight text-white sm:text-4xl">
              SERVER STATUS
            </h1>
            <p className="mt-1 text-sm text-zinc-400">
              Real-time node availability, player capacity, TPS / MSPT
              diagnostics, integration capabilities, and WebSocket stream state.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <button
              type="button"
              onClick={() => void copyServerAddress()}
              className="flex items-center gap-2 border border-purple-500/40 bg-purple-950/30 px-4 py-2.5 font-mono text-xs uppercase tracking-[0.15em] text-white transition hover:bg-purple-800/40"
            >
              {copiedIp ? (
                <>
                  <Check className="h-3.5 w-3.5 text-emerald-400" />
                  Copied play.rivalzsmp.fun
                </>
              ) : (
                <>
                  <Copy className="h-3.5 w-3.5 text-purple-300" />
                  {telemetry?.address || 'play.rivalzsmp.fun'}
                </>
              )}
            </button>
            <button
              type="button"
              onClick={() => void loadStatus(true)}
              className="flex items-center gap-2 border border-white/15 bg-[#0A090F] px-3.5 py-2.5 font-mono text-xs uppercase tracking-[0.15em] text-zinc-200 transition hover:border-white/30"
            >
              <RefreshCw className="h-3.5 w-3.5" />
              Refresh
            </button>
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
                    {telemetry.serverStatus || (telemetry.online ? 'ONLINE' : 'OFFLINE')}
                  </span>
                </div>
                <p className="mt-2 font-mono text-xs text-zinc-500">
                  {telemetry.freshness}
                  {telemetry.ageSeconds !== null ? ` · ${telemetry.ageSeconds}s ago` : ''}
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
                  {telemetry.tps1m !== null ? `${telemetry.tps1m.toFixed(1)} TPS` : '—'}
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
                    {telemetry.tps1m !== null ? telemetry.tps1m.toFixed(1) : '—'} /{' '}
                    {telemetry.tps5m !== null ? telemetry.tps5m.toFixed(1) : '—'} /{' '}
                    {telemetry.tps15m !== null ? telemetry.tps15m.toFixed(1) : '—'}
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
                        {item.pluginVersion || '—'} · {item.apiVersion || 'none'}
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
